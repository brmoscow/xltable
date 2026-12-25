OLAP cube definition
====================

Concept
-------

An OLAP cube in XLTable consists of measure groups and dimensions.

- Measure groups contain measures (for example, sum, count, average)
- Dimensions contain attributes (for example, regions, stores, time)

To make data available in Excel Pivot Tables, you must define the OLAP cube structure:

- which measures will be included
- which dimensions will be included
- which attributes each dimension contains
- which tables store data for measures and dimensions

If you have experience designing OLAP cubes in Microsoft SQL Server Analysis Services,
the overall logic will feel familiar.

In Analysis Services, cube structure is designed in a graphical environment and then deployed.
In XLTable, cube structure is defined using SQL scripts.

The definition is not locked in: a cube can be exported to the open
`Apache Ossie <https://github.com/apache/ossie>`_ semantic-model format for
dbt, Snowflake and AI agents — see :doc:`ossie`.

Three parts of the definition have pages of their own:

- :doc:`calculations` — calculated fields and smart measures (previous
  period, share, value at a date);
- :doc:`roles` — access to cubes, fields and rows;
- :doc:`sql_generation` — the SQL that XLTable builds from a definition,
  and how to make it match pre-aggregates.

Anatomy of a cube definition
----------------------------

Before diving into individual tags, keep two ideas in mind.

**Every block is a runnable SELECT.** A cube definition is a sequence of ordinary
SQL ``SELECT`` statements annotated with tags inside comments. Any single block can
be copied into a database client and executed as-is — it returns real rows. This is
the key mental model: you are writing normal SQL first, and the tags only tell
XLTable how to assemble those queries into an OLAP cube.

**A definition follows a fixed top-to-bottom order.** The blocks always appear in
this sequence:

.. code-block:: text

   WITH <cte> AS (...)            ← 1. CTEs (optional, shared by the whole cube)
   --olap_cube                    ← 2. cube-level block:
   --olap_calculated_fields ...        calculated fields and
   --olap_jinja ...                    cube-level Jinja (optional)
   --olap_source <MeasureGroup>   ← 3. measure groups (one or more)
   ...
   --olap_source <Dimension>      ← 4. dimensions (one or more)
   ...
   --olap_user_role               ← 5. user roles / access rules (optional)
   ...
   --olap_translations <lang>     ← 6. field names in other languages (optional)
   ...
   --olap_description             ← 7. semantics for AI agents (optional)
   --olap_ai_instructions              — at the end, see below
   ...

By convention blocks are separated by a blank line (the parser splits the
text by the ``--olap_*`` markers themselves, so the blank line is a style
recommendation, not a syntax rule). Refer back to this map as you read the
sections below, :doc:`calculations` and :doc:`roles`.

.. _cube_definition_storage:

Cube definition storage
-----------------------

A cube definition is a sequence of SQL scripts describing:

- measure groups
- dimensions
- relationships
- calculated fields
- access rules
- Jinja logic

XLTable reads definitions from one of two sources, selected by the
:confval:`CUBE_SOURCE` setting:

**Database table (default).** The scripts are stored in the analytical
database in a table named ``olap_definition``:

- ID — cube identifier
- Definition — SQL script defining cube structure

Every database that contains an ``olap_definition`` table appears in Excel
as a catalog, and every row of the table as a cube.

**Local folder** (``"CUBE_SOURCE": "folder"``). The scripts are plain
``.sql`` files in the folder set by :confval:`CUBES_FOLDER` (default
``cubes/``): one file = one cube, the file name without the extension is
the cube name. The file content is byte-for-byte the same definition text —
a file moved into the ``olap_definition`` table (or back) keeps working
unchanged. Excel sees a single catalog named ``Cubes``. Files are re-read
on every request, so saving a file in any SQL editor makes the change
visible immediately. In both modes the SQL of the cubes runs through the
same warehouse connection (:confval:`SERVER_DB` / :confval:`CREDENTIAL_DB`).

When a user connects from Excel:

1. XLTable reads cube definitions from the configured source
2. Displays available cubes
3. After selection, XLTable builds the list of measures and dimensions
4. Excel displays them in Pivot Table fields

Unified example
---------------

Follow this link for an example of creating an OLAP cube for a ClickHouse database: :ref:`unified_example` .

.. _cube_autogen:

Generating a cube automatically (autogen)
-----------------------------------------

A first-draft cube definition can be generated from a single table or view —
a working starting point that you refine by hand instead of writing the
definition from scratch.

In the **free desktop edition** the easiest way is the web wizard: open the
admin console (``http://127.0.0.1:5000/admin``) and open the **Create
cube** page. The wizard walks the same steps in the browser: filter the
warehouse tables by a substring and pick one, review how each column was
classified — and why, name the cube and save. If a cube file with that name
already exists, the wizard always asks — overwrite, save under another name
or cancel; nothing is ever overwritten silently. The saved cube appears on
the **Cubes** page of the web application (the live list of the cubes
folder with the parse status of each file, see :doc:`web_cubes`) and in
Excel immediately. The classification is applied as
proposed — to adjust a role, edit the saved ``.sql`` file in any SQL editor;
the server reloads it on save.

The same engine is also available from the command line:

.. code-block:: text

   XLTable.exe autogen                     # console wizard
   XLTable.exe autogen shop.sales          # direct: generate for a table
   XLTable.exe autogen shop.sales --full   # exact distinct counts (slower)

(on Linux: ``python main.py autogen ...``; the database connection is taken
from ``settings.json``, same as for the server.)

The web wizard, the console wizard and the direct call are fronts over one
generation engine. Another front is an AI assistant: with the
:doc:`MCP server <mcp>` connected, *“make a cube from the sales table”* runs
the same engine from the chat — see
:ref:`Creating cubes from the chat <mcp_create>`.

Autogen works from one table. When a coding agent should write a whole cube
from the DDL of several tables and a requirements document — measure groups,
joins, hierarchies, roles — give it the :ref:`cube definition skill
<cube_skill>` instead.

Autogen makes one light profiling pass over the table (row count, distinct
counts, min/max) and assigns a role to every column by rules:

- **date / datetime** columns become a ready **Year → Quarter → Month → Day**
  hierarchy;
- columns whose names signal a key or code (``id``, ``*_id``, ``code``,
  ``year`` …) become dimensions, even when numeric;
- numeric columns named like prices or rates (``price``, ``rate``,
  ``percent`` …) become **AVG** measures — summing them would be meaningless;
- numeric columns named like quantities or amounts (``qty``, ``quantity``,
  ``cnt``, ``count``, ``amount``, ``sum``, ``total``, ``units``, ``pieces``,
  ``weight``, ``volume``; matched as whole parts of the name, so
  ``qty_ordered`` and ``total_amount`` count too) become **SUM** measures
  even when they hold only a handful of small values;
- other numeric columns become **SUM** measures with number formats;
- booleans and small low-cardinality integers without such name signals
  (``grade``, ``status_code``) become category dimensions;
- text columns become dimensions; near-unique text on large tables
  (comments, URLs) is excluded from the cube;
- a ``count(*)`` measure is always added;
- an empty :tag:`olap_description` block is left at the end of the file, with
  a hint inside, for you to describe the cube to AI assistants (see
  :ref:`cube_ai_semantics`). Field-level descriptions and synonyms are never
  generated — only a person knows what the columns mean.

The result is a complete, commented cube definition in a ``.sql`` file
(``cubes/<table>.sql`` by default; an existing file is never silently
overwritten). With ``"CUBE_SOURCE": "folder"`` the cube is already live —
the server reads the same folder, so it appears in Excel right away. In
the default database mode, paste the file contents into the
``olap_definition`` table (see :ref:`cube_definition_storage`). Either
way, the file is the natural place to keep refining the cube: rename
translations, arrange folders, add relationships and access rules.

``--full`` uses exact ``count(distinct)`` instead of the approximate
aggregate during profiling — more precise classification on the boundary
cases, at the cost of a slower scan of large tables.

Cube definition rules
---------------------

Cube structure is defined using SQL tags embedded in SQL scripts.

Examples:

- olap_source
- olap_measures
- olap_dimensions

See the full list of tags: :ref:`sql_tags`

How to write tag values
^^^^^^^^^^^^^^^^^^^^^^^^

A tag is written inside a SQL comment and starts with ``--``. There are two ways a
tag carries a value, depending on the tag.

**Block tags — value is the rest of the line.** For tags such as ``olap_source``,
the value is everything that follows the tag on the same line, taken literally up to
the end of the line. Spaces are part of the value, so no quoting is needed:

.. code-block:: sql

   --olap_source Sales last year

Here the source name is ``Sales last year`` — all three words.

**Inline tags — value after** ``=`` **in backticks.** Field-level tags such as
``translation``, ``format``, ``hierarchy`` and ``folder`` attach to a single field
and take their value after an ``=`` sign, wrapped in backtick characters:

.. code-block:: sql

   stores.name as stores_name --translation=`Store` --folder=`Distribution`

The backticks mark where the value begins and ends, which is what lets a value
contain spaces (``Sales Quantity``) or punctuation (``#,##0;-#,##0``). Backticks are
used deliberately instead of single or double quotes so the value never clashes with
``'...'`` and ``"..."`` string literals that may appear in the field expression
itself. Multiple inline tags can be placed on the same line, each separated by a space.

.. _cube_backtick_literals:

String literals — write them with backticks
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Before parsing a definition, the server replaces every backtick with a single
quote, so a backtick is a legal stand-in for ``'`` **anywhere** in the cube —
not only in tag values:

.. code-block:: sql

   SELECT * FROM db.Times WHERE year_str IN (`2023`, `2024`)
   -- runs as: ... WHERE year_str IN ('2023', '2024')

Write all string literals in the SQL of a cube — level expressions, CTEs,
:tag:`olap_jinja` blocks, :tag:`olap_access_filters` values — with backticks.
A definition that contains no single quote can be pasted into the
``olap_definition`` table as-is; with ordinary ``'...'`` literals every quote
has to be doubled on insert, and Jinja blocks with quotes inside ``replace()``
calls are nearly impossible to escape by hand. The syntax check
(:ref:`validation_debugging`) reports a warning when it finds a single quote
in cube SQL.

The flip side of the substitution: an **identifier** can never be quoted with
backticks — it would turn into a string literal. Quote unusual column names
with double quotes (``t."bad name"``); BigQuery-style backtick-quoted table
names cannot appear inside a cube definition at all.

Measure group design
^^^^^^^^^^^^^^^^^^^^

The first step is defining the data source for a measure group.

Example:

.. code-block:: sql

   --olap_source Sales
   SELECT
   --olap_measures
       sum(sales.qty) as sales_sum_qty
   FROM db.Sales sales

The ``SELECT`` keyword is **mandatory**, not a stylistic choice: each
``olap_source`` block must be a complete, runnable SELECT statement. This lets you
copy any block into a database client and execute it as-is to verify it returns the
expected rows before XLTable ever uses it.

The order of blocks within an ``olap_source`` section is mandatory:

.. code-block:: text

   --olap_source <Name>         ← 1. source name
   SELECT                       ← 2. SELECT keyword (on its own line)
   --olap_measures              ← 3. section type (or --olap_dimensions)
       <field list>             ← 4. fields with aliases and tags
   FROM <table> <alias>         ← 5. main table
   LEFT JOIN ...                ← 6. joins (optional)

Important rules:

- table aliases must be unique across the cube
- the same table may be reused with a different alias

Measure definition
^^^^^^^^^^^^^^^^^^

A measure consists of:

1. source column
2. aggregation function
3. resulting column alias

Example:

.. code-block:: sql

   sum(sales.qty) as sales_sum_qty

Naming recommendation:

::

   <table_alias>_<aggregation>_<column>

Example:

::

   sales_sum_qty

Measure metadata tags
^^^^^^^^^^^^^^^^^^^^^

Additional tags may be defined on the same line:

- translation — display name in Excel (optional; if omitted, the field alias is used as the display name)
- format — numeric format in Pivot Tables

Example:

.. code-block:: sql

   sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity` --format=`#,##0;-#,##0`

Important: we place each measure on a new line, separated by commas.
Next, use the ``olap_measures`` tag before the list of measures to identify them for the OLAP cube.
This tag must be preceded by a ``SELECT`` statement, creating a standalone script that you can run in your database to see the results. 
Finally, add the ``olap_source`` tag followed by the measure group name on the same line; this tells the system whether the section contains a measure group or a dimension.


Dimension design
^^^^^^^^^^^^^^^^

We suggest reviewing the definition of measure groups first, as they are very similar to dimensions.

Dimensions define the analytical context for measures.

Typical examples:

- stores
- regions
- products
- time

Example:

.. code-block:: sql

   --olap_source Stores
   SELECT
   --olap_dimensions
       stores.id as store_id
      ,stores.store_name as store_name
   FROM db.Stores stores

Dimension metadata tags
^^^^^^^^^^^^^^^^^^^^^^^

Attributes may include tags such as translation (optional; if omitted, the field alias is used as the display name).

The ``translation`` value must be **unique within the cube** — it is the display name
Excel shows for the field, and duplicates would make two different fields
indistinguishable in the PivotTable field list.

Example:

.. code-block:: sql

   stores.store_name as store_name --translation=`Store`

Place the ``olap_dimensions`` tag before the attribute list, preceded by a SELECT statement to make the script executable. 
Above the SELECT statement, add the ``olap_source`` tag followed by the dimension name as it should appear in the Excel PivotTable. 
You can define multiple measure groups and dimensions this way, starting each with olap_source and separating the scripts with a blank line.


.. _cube_field_languages:

Field names in several languages
--------------------------------

When people in the company work in different languages, each of them can see
the cube's fields in their own language. The translations are written apart
from the fields, in a block at the end of the definition — one block per
language:

.. code-block:: text

   --olap_translations en
   Сату сомасы = Sales Amount
   Дүкен = Store
   Күндер = Dates
   Жыл = Year
   Ай = Month
   Сатылым = Sales
   Дүкендер = Stores

   --olap_translations de
   Сату сомасы = Umsatz
   Дүкен = Filiale

After the :tag:`olap_translations` tag comes a two-letter language code. Each
line of the block is ``Name = Caption``: on the left the name as the cube
defines it and on the right the caption in that language. A name is:

- the value of ``translation`` — for a measure, calculated field, dimension
  attribute or hierarchy level;
- the value of ``hierarchy`` — for a multi-level hierarchy;
- the name of a folder in the field list — the name written after
  ``olap_source`` or ``olap_calculated_fields``, or the value of ``folder``.

A folder and a hierarchy with the same name share one line of the block.
Empty lines and lines starting with ``--`` are skipped, so the block can
carry comments. The field definitions themselves stay as they are:
``--translation=`` next to a field keeps setting the field's name, and the
block adds captions for that name in other languages.

How it works:

- The value of ``translation`` (and of ``hierarchy``) stays the name of the
  field: Excel uses it in queries and stores it in the workbook. The block
  changes only the caption shown to the user.
- Excel sends the display language of Office with every request, and XLTable
  answers with the captions of that language. A user with English Office sees
  ``Sales Amount`` and ``Store``, a user with Kazakh Office —
  ``Сату сомасы`` and ``Дүкен``. No server setting is needed.
- A name that is missing from the block of the user's language is shown as
  it is — a block may translate only part of the cube.
- The column headers of a drillthrough sheet (double-click on a value) follow
  the same language.
- Workbooks travel between languages: a PivotTable built by one user opens
  and refreshes for a colleague with another language, and after **Refresh**
  the field list and the PivotTable headers switch to the colleague's
  language.

A few things keep their text after such a refresh, because Excel stores them
in the workbook: headers renamed by hand in the PivotTable, the title of a
slicer that was already inserted, and anything typed on the sheet. A
drillthrough sheet made earlier gets its columns rebuilt under the new
headers when it is refreshed in another language. Member values (store
names, product names, months) are warehouse data and are not translated by
the block. A ``CUBEMEMBER`` formula, the web application, the REST API and
MCP show the ``translation`` names.

The language codes are the usual two-letter ones; regional variants of a
language (US and UK English) share one code. Supported codes: ``ar``,
``az``, ``be``, ``bg``, ``ca``, ``cs``, ``da``, ``de``, ``el``, ``en``,
``es``, ``et``, ``fa``, ``fi``, ``fr``, ``he``, ``hi``, ``hu``, ``hy``,
``id``, ``is``, ``it``, ``ja``, ``ka``, ``kk``, ``ko``, ``ky``, ``lt``,
``lv``, ``mk``, ``mn``, ``ms``, ``nl``, ``no`` (``nb`` is read the same
way), ``pl``, ``pt``, ``ro``, ``ru``, ``sk``, ``sl``, ``sq``, ``sv``,
``tg``, ``th``, ``tk``, ``tr``, ``uk``, ``uz``, ``vi``, ``zh``.

A block runs to the next ``--olap_*`` tag or to the end of the definition.
The syntax check reports a language code that is not supported, a line that
is not ``Name = Caption``, a name that the cube does not have (for example
after a field or a folder was renamed), a name translated twice, and two
fields that end up with the same caption in one language — including a
caption equal to the name of a field that has no translation.


.. _member_order:

Member order
^^^^^^^^^^^^

Members of a level are returned to Excel in **alphabetical order of their
text**, and Excel shows them in the order the server returns them — it does
not sort OLAP members itself (Analysis Services behaves the same way: the
order of a level is the server's business). Every level value is text, so
``10`` comes before ``2`` and *August* before *January*. Make the text sort
the way you want it read:

- dates — ISO form ``YYYY-MM-DD``, months ``YYYY-MM``, quarters ``YYYY-Q1``;
- month and weekday names — prefix the number: ``01 January``, ``02 February``;
- numeric codes shown as numbers — pad with leading zeros in SQL
  (``lpad(toString(sales.code), 6, '0')`` in ClickHouse, ``lpad(code::text, 6, '0')``
  in PostgreSQL / DuckDB) or keep the natural key in the caption only when it is
  already fixed-width;
- sizes, stages and other business orders — prefix an ordinal: ``1 S``, ``2 M``,
  ``3 L``, ``4 XL``.

Label Filters in Excel ("greater than", "between" …) compare captions as text,
not as numbers (see :ref:`excel_pivot_filters`): fixed-width codes padded with
leading zeros filter by range correctly.

Hierarchies
^^^^^^^^^^^

Hierarchy defines parent-child relationships between dimension attributes.

Example:

.. code-block:: sql

   times.year as times_year --hierarchy=`Dates`
   times.quarter as times_quarter --hierarchy=`Dates`
   times.month as times_month --hierarchy=`Dates`
   times.day as times_day  --hierarchy=`Dates`

When a user selects a member deep inside a hierarchy, by default the filter
includes the whole path: picking a quarter with the year expanded produces
``year = '2024' AND quarter = 'Q2'`` in the ``WHERE`` clause. If member values
of every level are globally unique (they never repeat under different parents),
you can add the ``--filter_no_parents`` tag to any level of the hierarchy —
then only the selected member itself is filtered (``quarter = 'Q2'``), which
keeps rows whose parent has changed over time (for example, a product that
moved to another category). See :doc:`reference` for details.

.. _relationships:

Relationships
^^^^^^^^^^^^^

Relationships connect measures and dimensions.

Example:

.. code-block:: sql

   FROM db.Sales sales
   LEFT JOIN db.Stores stores ON sales.store_id = stores.id

Rules:

- always use LEFT JOIN
- joins must be explicit

A dimension is linked to a measure group through a **shared table alias**: the
alias used in the measure group's ``LEFT JOIN`` (for example ``LEFT JOIN db.Stores stores``)
must match the alias of the dimension's own source (``--olap_source Stores ... FROM db.Stores stores``).
XLTable connects the two on that identical alias, so keep aliases consistent across the cube.

.. _cube_dimension_from:

A dimension source without ``LEFT JOIN`` ends with its ``FROM`` line. The table
and alias on that line are what the joins of the measure groups are matched
against. A comment at the end of the line, or on the lines after it, is
ignored. Any other text after the ``FROM`` line — a ``WHERE`` condition, for
example — stops the cube from loading with an error that names the source,
and the syntax check (:ref:`validation_debugging`) reports the line.

To restrict the rows of a dimension table, define a :ref:`CTE <cte>` with the
condition and name it in the dimension's ``FROM`` and in the ``LEFT JOIN`` of
every measure group:

.. code-block:: sql

   WITH active_models AS (
       SELECT * FROM db.Models WHERE status = `active`
   )

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity`
   FROM db.Sales sales
   LEFT JOIN active_models models ON sales.model_id = models.id

   --olap_source Models
   SELECT
   --olap_dimensions
    models.name as models_name --translation=`Model`
   FROM active_models models

The filter lists and the measures then use the same set of rows; sales of the
models left out of the CTE are shown under the empty item.

Measure groups support both direct and indirect dimension relationships. Each link must be defined on a new line.
Indirect connections occur when a dimension links to a measure group via an intermediary dimension.

Special relationship types
^^^^^^^^^^^^^^^^^^^^^^^^^^

many-to-many:

.. code-block:: sql

   LEFT JOIN db.Managers managers ON sales.store_id = managers.store_id --relationship=`many-to-many`

Many-to-many relationships follow the classic Analysis Services model, where dimensions lack a unique key. Instead, a single measure group value maps to multiple dimension rows. For example, multiple managers can be assigned to the same store, causing overlapping results when filtering.

.. _m2m_totals:

**Totals.** A many-to-many level on rows or columns repeats the value of the
shared key for every dimension row: with managers Alice and Emma both assigned
to region North, each manager row shows the whole of North. The totals that do
not contain the many-to-many level — ``[All]`` and the subtotals of other
dimensions — count every fact row **once**: the region subtotal and the grand
total show North one time, not twice. The same holds for an item collapsed in
the PivotTable with the many-to-many level under it: its row shows the fact
rows once. With the level only in a filter the
engine already joins ``(SELECT DISTINCT key FROM dimension WHERE ...)``, so
nothing is multiplied there.

**Facts with no row in the dimension table.** A fact row whose key has no row
in the many-to-many dimension table — sales of a region with no manager, or
of a store with no region when managers are linked to regions — is shown
under the empty item of the level, the same as for an ordinary field, and is
counted in the subtotals and the grand total. The grand total is therefore
the same with and without the many-to-many level in the PivotTable. Example:
total sales are 150 077, of which 148 belong to regions with no manager;
with ``Manager`` on rows the empty item includes these 148 and the grand
total stays 150 077.

A **filter** on a many-to-many level keeps only the fact rows linked to the
selected items: the engine joins the filtered dimension rows with ``JOIN``.
When the empty item is among the selected ones, it stands for the dimension
rows with an empty name; fact rows with no row in the dimension table are
not included. To filter by them, give such keys a row in the dimension
table — for example a manager named ``No manager`` for every region without
one.

What the engine does inside, for a measure group whose many-to-many level is
on the axes:

1. numbers the copies of each key in the dimension subquery —
   ``row_number() over (partition by region order by region) as managers__n``
   around the ``SELECT DISTINCT`` it already builds — and joins it with
   ``LEFT JOIN`` (``JOIN`` when the level is also filtered);
2. adds a twin of every measure column to the row-level ``SELECT``:
   ``CASE WHEN COALESCE(managers__n, 1) = 1 THEN sales.qty ELSE NULL END as sales_qty__m2m``
   (a fact row with no row in the dimension table has no copy number and
   counts as the first copy);
3. aggregates the twin in the grouping sets without the level:
   ``CASE WHEN grouping(MANAGERS_NAME_GR) = 1 THEN sum(sales_qty__m2m) ELSE sum(sales_qty) END``.
   When some items of another field are collapsed, the condition also covers
   their rows: ``grouping(MANAGERS_NAME_GR) = 1 OR MANAGERS_NAME_GR = '[All]'``.

Queries without a many-to-many level on the axes generate the same SQL as
before. Limits:

- ``count(*)`` has no column, so no twin is built and the total counts the
  copies — use ``count(fact.id)``;
- two many-to-many dimensions on the axes of one measure group: the fact row
  is counted once only in the grouping sets where **both** are rolled up;
- a coarser level of the same many-to-many dimension (brand group with brands
  on rows) sums the copies of its brands as before;
- a level of a dimension joined *through* the many-to-many source (a
  ``Supervisors`` table joined to ``Managers``) on the axes without a level of
  the many-to-many source itself: the copies are summed as before.

one-table:

.. code-block:: sql

   --olap_source Sales
   SELECT ...
   FROM db.sales sales
   LEFT JOIN db.sales sales --relationship=`one-table`

For denormalized sources like ClickHouse, use the relationship=`one-table` tag to link measures and dimensions within a single table. This bypasses the unique alias rule and the LEFT JOIN operation. The OLAP server will query the flat table directly; no ON clause or join columns are required.

part-source:

.. code-block:: sql

   --olap_source Sales
   SELECT ...
   FROM db.Sales sales
   LEFT JOIN db.Currencies curr on sales.currency = curr.id --relationship=`part-source`

By default, a ``LEFT JOIN`` whose alias matches another ``olap_source`` is treated as
a relationship to that other source (see :ref:`Relationships <relationships>`). Use
``relationship=`part-source``` when the joined table is **not** a separate cube source
but simply an extra table that belongs to the current source — a lookup table or a
helper join needed to compute its measures or attributes (for example attaching a
``Currencies`` reference to convert amounts).

The join is then treated as part of the current ``olap_source`` block only: it does
**not** register the table as a cube-wide source and does **not** create a new join
path that other measure groups or dimensions could connect through. Use it whenever
you need an auxiliary table inside one source without exposing it to the rest of the cube.

.. _drillthrough:

Drillthrough
------------

Drillthrough returns the raw detail rows behind an aggregated cell. When a user
double-clicks a value in an Excel Pivot Table, Excel sends a ``DRILLTHROUGH``
request and XLTable answers with a flat table of detail rows — the individual fact
records that were summed into that cell.

You declare which columns those detail rows contain **per measure group**, with the
``olap_drillthrough`` tag placed inside an ``olap_source`` block, after its
``LEFT JOIN`` clauses and **before** ``--olap_jinja`` if the source has one
(everything after ``--olap_jinja`` belongs to the Jinja template — a drillthrough
tag placed there would be rendered into the SQL of every query and break it):

.. code-block:: sql

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity`
   ,sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`
   FROM db.Sales sales
   LEFT JOIN db.Stores stores ON sales.store = stores.id
   LEFT JOIN db.Models models ON sales.model = models.id
   LEFT JOIN calendar times ON sales.date_sale = times.day_str
   --olap_drillthrough
   stores_name, models_name, times_day_str, sales_sum_qty, sales_sum_sum

The tag value is a **comma-separated list of fields already defined in the cube**.
Each entry may be the field's SQL alias (``stores_name``) or its ``translation``
display name (``Store``) — both resolve to the same field. Order is preserved: the
columns appear in the detail table in the order listed.

How it works:

- **Per measure group.** Each measure group has its own list, because each has its
  own granularity. Drilling a ``Sales`` cell returns Sales detail; drilling a
  ``Stock Quantity`` cell returns Stock detail.
- **The clicked measure picks the group.** The measure in the drilled cell selects
  which ``olap_source`` (fact table) the detail rows come from.
- **Measures are returned raw.** A measure listed here is emitted as its underlying
  column with the aggregation removed (``sum(sales.qty)`` → ``sales.qty``), so each
  row shows the individual fact value, not a total. ``count(...)`` becomes the
  literal ``1`` (one per row). This works only for measures that are a **single
  aggregate over a plain expression**: a compound expression combining several
  aggregates (``sum(sales.sum) / sum(sales.qty)``) or a conditional/uniq aggregate
  (``sumIf``, ``uniqExact``, ...) has no meaningful per-row value, so its column
  is skipped in the detail table (the syntax checker warns about such fields in
  the ``olap_drillthrough`` list).
- **Joins are resolved automatically.** Columns from related dimension tables pull
  in the necessary ``LEFT JOIN`` chain, including multi-hop paths
  (``Sales`` → ``Stores`` → ``Regions``). Relationships tagged
  ``relationship=`one-table``` produce no join, as in regular queries — the
  dimension columns are read directly from the fact table. The measure group's
  ``relationship=`part-source``` helper joins are always included, so measures
  computed through a lookup table (for example a currency conversion) drill
  through correctly.
- **Filters apply.** The cell's row, column and slicer context becomes the ``WHERE``
  clause, using the same row-level security and filtering as normal queries.
- **CTEs and Jinja apply** exactly as for regular queries (measure-group Jinja, then
  the cube CTE, then cube-level Jinja), with the same ``context`` object — the
  user, their groups and the clicked cell's filters are available to the
  templates (see the drillthrough note in :ref:`jinja_var`).

If a measure group has no ``olap_drillthrough`` tag, drilling a cell of that group
falls back to returning just the clicked measure as a single column.

.. note::

   Calculated fields cannot be drilled through — they are computed from measures
   that may span several measure groups and have no single set of underlying rows.
   Drilling a calculated field returns a clear message instead of data, matching
   Analysis Services behavior. A calculated field listed inside
   ``olap_drillthrough`` is skipped the same way as a compound measure.

For the end-user experience in Excel, see :ref:`excel_drillthrough`.

.. _cte:

CTE
---

CTE scripts define temporary datasets used in cube SQL.

A CTE is declared once, at the very top of the cube definition (before the
``olap_cube`` block). It is shared across the whole cube: every measure group and
dimension source can reference it, just like a real table.

Example:

.. code-block:: sql

   WITH calendar AS (
       SELECT ...
   )

Everything above ``--olap_cube`` is the CTE zone, and it is prepended **to
every SQL query the server generates** for the cube — measure-group queries,
filter dropdown lists, drillthrough. Two practical consequences:

- Keep it cheap. A CTE that scans a fact table is re-executed by each of
  those queries. A calendar belongs in a physical date table when the
  warehouse has one; otherwise generate it from a sequence — ``numbers()``
  in ClickHouse, ``generate_series`` in PostgreSQL / Greenplum / DuckDB,
  ``GENERATE_DATE_ARRAY`` in BigQuery, ``sequence`` in Trino / Databricks.
- Do not write ``--`` comments or ``--olap_*`` literals in the zone — a
  comment would be parsed as a tag and cut the definition.

CTE as a data source
^^^^^^^^^^^^^^^^^^^^

CTEs can serve as data sources for both measure groups and dimensions —
reference the CTE name in a ``FROM`` or ``LEFT JOIN`` clause and give it an
alias as usual. A calendar dimension built from a CTE:

.. code-block:: sql

   WITH calendar AS (
       SELECT toDate(d) AS day_str,
              formatDateTime(d, `%Y-%m`) AS month_str,
              toString(toYear(d)) AS year_str
       FROM (SELECT toDate(`2020-01-01`) + number AS d FROM numbers(4000))
   )

   --olap_source Dates
   SELECT
   --olap_dimensions
    times.year_str as times_year_str --translation=`Year` --hierarchy=`Dates`
   ,times.month_str as times_month_str --translation=`Month` --hierarchy=`Dates`
   FROM calendar times

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`
   FROM db.Sales sales
   LEFT JOIN calendar times ON sales.date_sale = times.day_str

The usual linking rule applies unchanged: the dimension and the measure
group connect through the **same name and alias** (``calendar times`` in
both). A ``LEFT JOIN`` on the same CTE under a different alias — or on a
copy of the CTE under another name — does not link; the measure then
ignores the dimension and silently shows the grand total in every row, so
verify the link with a live query (put the dimension on rows and check the
numbers differ).

Dialect notes
^^^^^^^^^^^^^

The CTE text is passed to the warehouse verbatim, so it must be valid SQL
of **your** dialect; XLTable does not translate it. Points that differ
between warehouses:

- Sequence generators differ (see the list above) — a cube moved to another
  warehouse usually needs its calendar CTE rewritten.
- ClickHouse evaluates a ``WITH`` subquery at each place it is referenced,
  it does not materialize the result; a heavy CTE referenced by several
  joins costs several executions.
- Recursive CTEs (``WITH RECURSIVE``) are not available in every warehouse
  and version — check your warehouse documentation before relying on one.
- The backtick rule applies inside the CTE zone like everywhere else in a
  definition: every backtick becomes a single quote (write string literals
  with backticks, see `String literals — write them with backticks`_), so
  BigQuery-style backtick-quoted table names cannot be used.

.. _cube_ai_semantics:

Semantics for AI agents
-----------------------

A cube definition can carry a description of itself, written for an AI
assistant that queries the cube over :doc:`MCP <mcp>`. Four optional tags
hold it:

- :tag:`olap_description` — cube level: what the data is, its grain, which
  questions the cube answers;
- :tag:`olap_ai_instructions` — cube level: free-form instructions the
  assistant should follow for this cube;
- :tag:`description` — field level: business meaning, units, caveats;
- :tag:`synonyms` — field level: alternative names of the field, separated
  by ``;``.

.. code-block:: sql

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`
        --description=`Revenue including VAT, in KZT`
        --synonyms=`revenue;turnover;sales`
   FROM db.Sales sales

   --olap_description
   Sales fact cube, one row per sale line.

   Answers questions about revenue and quantity by store, model and period.
   --olap_ai_instructions
   Compare years only over completed months.

The two cube-level blocks run to the next ``--olap_*`` tag or to the end of
the definition, so write them **at the very end** of the file, after the user
roles. Lines starting with ``--`` inside a block are comments and do not
become part of the text.

These tags are metadata for assistants only: Excel and the XMLA path ignore
them, the generated SQL does not change, and the file stays
connection-agnostic — the same definition works unchanged on any XLTable
server. What the assistant does with them, and how sample values of
low-cardinality dimensions are added from the live engine, is described in
:ref:`mcp_semantics`.

.. _validation_debugging:

Validation and debugging
------------------------

Two facilities help you confirm a cube definition is correct and inspect what
XLTable actually runs against the database.

**Check the definition before connecting** — add the ``definition_check_on`` tag to
the cube definition. When present, XLTable performs a mandatory syntax validation of
the whole definition before connecting to data; findings of severity **error** refuse
the connection with an error message, so a broken definition never reaches users
(warnings — naming style, missing translations — are only reported, the cube keeps
working).

**Inspect the generated SQL** — set ``WRITE_LOG`` to ``true`` in ``settings.json``.
XLTable then writes every generated SQL query to the log folder
(``...\xltable\log``), letting you see the exact statements produced for the user's
field selection. This is the fastest way to debug unexpected results or performance
issues. Changes to ``settings.json`` are picked up automatically within a few
seconds — no restart is needed.

A practical workflow is: run each ``olap_source`` block on its own in a database
client (every block is a runnable SELECT), then enable ``definition_check_on`` and
``WRITE_LOG`` to validate the full definition and review the final SQL.

Jinja scripts
-------------

Jinja templates let you modify the generated SQL dynamically — for performance
optimization, conditional SQL logic and advanced metrics — using the ``--olap_jinja``
tag inside the cube. Scripts receive the current SQL text and a rich ``context``
describing the request.

Jinja has its own chapter: see :doc:`jinja` for scripts, the ``context`` object
reference and template debugging.

Some examples
-------------

This section contains examples of the most common cube configuration scenarios.

Cube from a single denormalized table
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

When all data resides in one flat table, use ``relationship=`one-table``` to link measures and dimensions without a real join:

.. code-block:: sql

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity`      --format=`#,##0;-#,##0`
   ,sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`        --format=`#,##0.00;-#,##0.00`
   FROM db.Sales sales
   LEFT JOIN db.Sales sales --relationship=`one-table`

   --olap_source Stores
   SELECT
   --olap_dimensions
    sales.store as sales_store --translation=`Store`
   FROM db.Sales sales 

Measures and dimensions from separate tables with one-table relationship
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Use this pattern when measures and dimensions live in different tables but the dimension data
is fully repeated in each fact row — no separate key join is needed.
The ``relationship=`one-table``` tag tells XLTable to query each table independently
and match dimension values directly from the fact rows, bypassing a traditional JOIN.

This is the recommended approach when filter value lookups (the lists of values shown in Excel slicers)
should run against a small, fast dimension table, while the main aggregation query runs against
a large denormalized fact table. Keeping the two queries separate avoids scanning the entire
fact table just to populate a filter dropdown.

.. note::

   The dimension field used for matching (``store`` in this example) must exist in both tables —
   in the dimension table for the filter lookup, and in the fact table for applying the filter to the main query.
   Write it **without a table alias** (``store``, not ``stores.store``): the expression is pasted
   unchanged into the query against the fact table, where the alias ``stores`` does not exist
   because a ``one-table`` join is never emitted. For the same reason a dimension that reads the
   fact table itself must use the **same alias as the fact block** (``sales`` in the previous example).

.. code-block:: sql

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity`      --format=`#,##0;-#,##0`
   ,sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`        --format=`#,##0.00;-#,##0.00`
   FROM db.Sales sales
   LEFT JOIN db.Stores stores --relationship=`one-table`

   --olap_source Stores
   SELECT
   --olap_dimensions
   store as sales_store --translation=`Store`
   FROM db.Stores stores

------------------------------------------------------------

Cube design rules and recommendations
-------------------------------------

The first part of this section lists **required rules** — they are part of
the cube definition syntax, and a cube that violates them will not work
correctly. The second part contains **recommendations** that keep cubes
fast and maintainable.

Required rules
^^^^^^^^^^^^^^

Naming conventions:

- measures → ``<table_alias>_<aggregation>_<column>``
- dimensions → ``<table_alias>_<column>``
- aliases must be unique

Table alias rules:

- every source must have a unique alias
- aliases must remain stable

Join rules:

- always use LEFT JOIN
- define joins explicitly

Recommendations
^^^^^^^^^^^^^^^

Dimension strategy:

- use descriptive attributes
- avoid high-cardinality fields

Hierarchy design:

- build logical parent-child structures
- maintain natural ordering

Measure design:

- keep aggregations simple
- avoid nested SQL

Calculated fields:

- use only when required
- keep readable and testable

Performance:

- minimize joins
- pre-aggregate data in database
- reduce cube complexity

Cardinality:

- avoid using IDs as primary dimensions
- prefer grouped attributes

Jinja:

- use for small SQL adjustments
- avoid complex logic

Security:

- define roles early
- restrict sensitive measures

Maintainability:

- separate blocks clearly
- version control cube definitions

Design philosophy:

SQL first.

Everything in XLTable cubes is defined using SQL:

- structure
- logic
- metadata
- security

