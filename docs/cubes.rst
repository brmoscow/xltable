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
sections below.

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

.. _calculated_fields:

Calculated fields
-----------------

Calculated fields are virtual measures computed from other measures.

They are declared once for the whole cube, in a block that starts with the
``olap_cube`` tag followed by an ``olap_calculated_fields`` tag (whose value is
the folder name shown in the Excel field list).

Example:

.. code-block:: sql

   --olap_cube
   --olap_calculated_fields Calculated fields
   (sales_sum_sum / nullif(sales_sum_qty, 0)) as avg_price --translation=`Average Price`

What an expression may contain
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

The expression is ordinary SQL of your warehouse, placed into the **outer
SELECT** of the generated query — it is never translated or interpreted by
XLTable. Anything the warehouse accepts in a select list works:

- arithmetic and parentheses: ``(a - b) / nullif(a, 0)``;
- functions of your database: ``round(...)``, ``greatest(...)``, ``coalesce(...)``;
- conditions: ``case when sales_sum_sum > 0 then ... else ... end``;
- window functions over the result rows: ``sum(sales_sum_sum) over ()``.
  Note that the result rows include the subtotal and grand-total rows the
  PivotTable asked for (they come from the same ``GROUPING SETS`` query),
  so a window over the whole result counts every value several times — a
  "share of total" built this way is wrong (with one dimension on rows the
  total row shows 50%, with two 33%). Use the measure-group pattern of
  `Typical examples`_ instead.

Refer to measures by their **SQL aliases** (``sales_sum_sum``), not by raw
table columns — by the time the expression runs, the per-group queries have
already aggregated and the raw rows are gone. For the same reason do **not**
wrap the aliases in ``sum()`` or another aggregate: the inputs are aggregated
values already.

An expression may also reference the alias of **another calculated field** —
in any order of declaration and across ``--olap_calculated_fields`` blocks:

.. code-block:: sql

   --olap_cube
   --olap_calculated_fields Calculated fields
    (sales_sum_sum / nullif(sales_sum_qty, 0)) as avg_price --translation=`Average Price`
   ,(avg_price * 1.2) as avg_price_vat --translation=`Average Price incl. VAT`

The server expands such references into the underlying measure expression when
it builds the cube, so the derived field behaves exactly as if the full
expression were written out by hand. Circular references (including a field
referencing itself) are rejected with a clear error — the syntax check in the
admin console reports them as well.

A measure referenced by a selected calculated field is pulled into the SQL
automatically, even when the measure itself is not on the PivotTable. Helper
measures that exist only to feed calculated fields are typically declared with
``--hide`` so they never clutter the field list.

.. note::

   An expression without Jinja is normalized to upper case when the SQL is
   built, so do not rely on case-sensitive **string literals** inside it —
   a literal like ```n/a``` comes out as ```N/A```. If you need exact case,
   put the expression through Jinja (see below) — a template is rendered as
   written.

Division by zero and NULL
^^^^^^^^^^^^^^^^^^^^^^^^^

A measure may be ``NULL`` (no matching rows — especially when the inputs
come from different measure groups) or zero for a given cell. Always guard
division against ``NULL`` and zero with ``nullif``, as in the examples
above: ``sales_sum_sum / nullif(sales_sum_qty, 0)`` returns ``NULL``
instead of failing where nothing was sold. When a ``NULL`` input should be
treated as zero (for example returns that simply did not happen), wrap it in
``coalesce(..., 0)``.

.. _cube_empty_cells:

Empty cells
^^^^^^^^^^^

A measure that is ``NULL`` for a cell is an **empty cell** in the
PivotTable, not ``0``. A zero returned by the warehouse stays ``0``.

This holds for every source of ``NULL``: a measure group with no rows for
the cell, a calculated field that returns ``NULL`` (for example
``nullif(sales_sum_qty, 0)``), a previous-period measure without a previous
period, a total where the filters leave no rows.

A row or a column in which **every** measure of the PivotTable is empty is
not shown. A row with at least one value stays, and only its empty cells
are blank. To hide rows by a condition, make every measure placed in the
PivotTable return ``NULL`` for them — for example wrap each one in
``nullif(..., 0)``. The Excel option **Show items with no data on rows**
(and **on columns**) does not bring such rows back.

To show ``0`` where there is no data, wrap the measure in
``coalesce(..., 0)``. One difference from Analysis Services to keep in mind
when moving a cube: Analysis Services by default turns a ``NULL`` stored in
a fact column into ``0``, while ``sum`` over rows that are all ``NULL``
returns ``NULL`` — an empty cell. Where the zero is wanted, write
``sum(coalesce(sales.qty, 0))``.

A floating-point ``NaN`` from the warehouse (for example ``0 / 0`` in
ClickHouse) is treated the same way as ``NULL``: the cell is empty.

The web PivotTable, the REST API and MCP return such a value as ``null``
and leave out a row in which every measure is ``null``.

Combining measures from different groups (FULL JOIN)
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

A calculated field may combine measures from **different** measure groups:
each group runs as its own aggregated query and the per-group results are
merged with a ``FULL JOIN`` on the shared dimension attributes before the
expression is applied, so any measure alias defined in the cube can be
referenced. Consequences to keep in mind:

- A dimension combination present in one group but not the other produces a
  row where the missing group's measures are ``NULL`` — guard with
  ``coalesce`` / ``nullif``. In the PivotTable such a measure is an empty
  cell (:ref:`cube_empty_cells`).
- A dimension that only one group is related to is ignored by the other
  group: its measures repeat their total — under the current filters and
  the dimensions the group *is* related to — in every member of that
  dimension (the Analysis Services behaviour for unrelated dimensions).
  This is what the "share of total" pattern below relies on; for any other
  expression over both groups use only dimensions **shared** by all groups
  involved.
- The merged result grows with the number of combinations; a calculated field
  over three groups joins three aggregated result sets.

Evaluation order: filters first, totals recomputed
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

The order is: **filters → aggregation → FULL JOIN → calculated field**.
PivotTable filters, slicers and the role's access filters go into the
``WHERE`` clause of each measure-group query, so a calculated field always
sees already-filtered, already-aggregated inputs.

Excel requests subtotals and grand totals as separate queries at a coarser
grouping, and the expression is **recomputed from the re-aggregated inputs**
at every level. A ratio therefore behaves like in Analysis Services: the
total of ``sales / qty`` is ``total sales / total qty`` (a weighted ratio),
not the sum or average of the per-row ratios.

Display: translation, format, folder
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Calculated fields take the same per-field tags as measures:

- :tag:`translation` — display name in Excel (must be unique in the cube);
- :tag:`format` — Excel number format string, e.g. ``--format=`0.0%``` for
  ratios;
- :tag:`hide` — hide the field from everyone (for intermediate steps);
- ``--description`` / ``--synonyms`` — AI semantics for MCP clients
  (see :ref:`cube_ai_semantics`).

The value of the ``--olap_calculated_fields`` tag itself is the **folder**
name under which the fields appear in the Excel field list.

Typical examples
^^^^^^^^^^^^^^^^

Margin, share of total, average price, and year-over-year growth — the
bread-and-butter calculated fields:

.. code-block:: sql

   --olap_cube
   --olap_calculated_fields Calculated fields
    (sales_sum_sum - sales_sum_cost) / nullif(sales_sum_sum, 0) as calc_margin
        --translation=`Margin %` --format=`0.0%;-0.0%`
   ,sales_sum_sum / nullif(sales_sum_qty, 0) as calc_avg_price
        --translation=`Average Price` --format=`#,##0.00`
   ,sales_sum_sum / nullif(salesall_sum_sum, 0) as calc_share
        --translation=`Share of Total` --format=`0.0%`
   ,(sales_sum_sum - salesly_sum_sum) / nullif(salesly_sum_sum, 0) as calc_yoy
        --translation=`Growth YoY` --format=`0.0%;-0.0%`

Notes on the examples:

- For a share or a running total that is only needed *in a report*, the
  **Show Values As** calculations of the Excel pivot table (% of Grand Total,
  % of Parent Row Total, Running Total In, Rank) need no cube change at all —
  see :ref:`excel_show_values_as`. A share defined in the cube is for when it
  must be a reusable measure: in other calculated fields, for AI clients and
  the web pivot table, or with a denominator Excel cannot build.
- ``salesall_*`` / ``salesly_*`` are measured by one line with
  :ref:`smart_measures` (``--exclude`` / ``--offset``); the hand-written
  variant shown below is what the tag does inside.
- ``calc_share`` — the share of a product (brand, manufacturer, …) in total
  sales — divides by a measure of a **second measure group over the same
  fact table** that is *not* joined to the product dimension:

  .. code-block:: sql

     --olap_source Sales all products
     SELECT
     --olap_measures
      sum(salesall.amount) as salesall_sum_sum --translation=`Sales Amount all products` --hide
     FROM db.Sales salesall
     LEFT JOIN db.Stores stores ON salesall.store_id = stores.id
     LEFT JOIN calendar times ON salesall.date_sale = times.day_str

  A product on rows or in a filter changes ``sales_sum_sum`` but not the
  denominator, while the other filters (period, region) apply to both — so a
  product row shows its share and a total row shows 100%; with Region and
  Product on rows the denominator is the region subtotal. A window
  ``sum(sales_sum_sum) over ()`` does **not** work here, see the note under
  `What an expression may contain`_. The variant "share in the stores where
  the product is present" needs a presence table and a ``many-to-many``
  denominator: :ref:`jinja_share_presence`.
- ``calc_yoy`` divides by ``salesly_*`` — the same measure a year back, one
  line with ``--offset`` (the *Sales last year* measures of the
  :ref:`unified example <unified_example>`). The growth field then divides
  the two measures as usual. For AI clients the same question is
  answered without a dedicated field by the ``compare_periods`` MCP operator
  (see :ref:`mcp_operators`).

Jinja in expressions
^^^^^^^^^^^^^^^^^^^^

An expression may contain Jinja (``{{ ... }}`` / ``{% ... %}``). It is
rendered with the same ``context`` object as cube Jinja scripts — the
``cube`` and ``request`` namespaces are available, so the expression can
adapt to what the user selected: for example, build a window
``partition by`` over the currently selected dimension levels, or switch a
formula depending on the dimensions in play. See :doc:`jinja` for the
context reference and debugging tools.

.. _smart_measures:

Smart measures
--------------

Three typical calculations — *the same measure for the previous period*,
*the measure without one of the dimensions* (the denominator of a share) and
*the value at a date* (stock, prices, balances) — are written as one measure
line with a tag instead of a second measure group and a Jinja script. Every
derived measure is declared explicitly, with its own alias, name and format,
like in Databricks metric views or Cube.

.. list-table::
   :header-rows: 1
   :widths: 30 70

   * - Tag
     - On a measure it gives
   * - :tag:`offset`
     - the same measure for the previous period (``--offset=`-1 year```)
   * - :tag:`exclude`
     - the measure without the dimensions of a source — the denominator of a share
   * - :tag:`semi`
     - the value at the last (first) day of the period instead of the sum — stock, prices, headcount

The calendar
^^^^^^^^^^^^

Mark the levels of the date hierarchy with :tag:`date` so the server knows
which dimension is the calendar and what grain each level has:

.. code-block:: sql

   --olap_source Dates
   SELECT
   --olap_dimensions
    times.year_str  as times_year_str  --hierarchy=`Dates` --translation=`Year`  --date=`year`
   ,times.month_str as times_month_str --hierarchy=`Dates` --translation=`Month` --date=`month`
   ,times.day_str   as times_day_str   --hierarchy=`Dates` --translation=`Day`   --date=`day`
   FROM calendar times

One calendar per cube; the ``FROM`` alias of this source (``times``) is the
*calendar alias* used by the measure groups' joins.

Previous period: ``--offset``
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

.. code-block:: sql

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity`
   ,sum(sales.qty) as sales_py_qty  --translation=`Sales Quantity PY` --offset=`-1 year`
   FROM db.sales sales
   LEFT JOIN calendar times ON sales.date_sale = times.day_str

``Sales Quantity PY`` is the same measure one year back: with Year = 2025 in
the report filter it shows 2024; with months on rows, March 2025 shows March
2024; a slicer by store applies to both. Growth is an ordinary calculated
field: ``(sales_sum_qty - sales_py_qty) / nullif(sales_py_qty, 0)``.

Rules:

- The interval is ``<±N> year|quarter|month|week|day``. The fact's date
  column must be of a date/datetime type of your warehouse (the server
  shifts it with the warehouse's own function).
- For string dates, 52/53-week and fiscal calendars use a **key column** of
  the calendar instead of an interval: ``--offset=`times.py_day``` — a column
  that holds "the matching day a year ago" the way *you* define it. The join
  becomes ``ON sales.date_sale = times.py_day``.
- The join between the measure group and the calendar must be a single
  equality ``fact.column = calendar.column``.
- Without any calendar level in the query — not on the axes, not in filters,
  not in slicers — there is nothing to compare with, as with ``ParallelPeriod``
  of ``[All]`` in Analysis Services; the cell is empty (see `Limits`_).
- Drillthrough on the measure returns the rows of the shifted period.

Share without a dimension: ``--exclude``
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

.. code-block:: sql

   --olap_source Sales
   SELECT
   --olap_measures
    sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity`
   ,sum(sales.qty) as sales_all_qty --translation=`Sales Quantity all models` --exclude=`Models` --hide
   FROM db.sales sales
   LEFT JOIN db.models models ON sales.model = models.id
   LEFT JOIN calendar times ON sales.date_sale = times.day_str

   --olap_cube
   --olap_calculated_fields Calculated fields
    sales_sum_qty / nullif(sales_all_qty, 0) as calc_share --translation=`Share of models` --format=`0.0%`

``sales_all_qty`` ignores the dimensions of the source ``Models``: with Model
on rows every row shows the total over all models (under the other filters),
so ``calc_share`` is the model's share; with Region and Model on rows the
denominator is the region subtotal. The argument is the name of a
``--olap_source`` with ``--olap_dimensions`` (several — comma-separated);
to exclude a single attribute, move it into its own source.

.. _semi_measures:

Value at a date: ``--semi``
^^^^^^^^^^^^^^^^^^^^^^^^^^^

Stock, prices, headcount, exchange rates, balances are values *at a date*: the
sum of thirty daily stock levels means nothing — a month needs the stock at
its last day, and a year the stock at December 31, not the sum of twelve
months (``LastChild`` / ``LastNonEmpty`` in Analysis Services, ``LASTDATE``
in Power BI). Tag the measure with ``--semi``:

.. code-block:: sql

   --olap_source Stock
   SELECT
   --olap_measures
    sum(stock.qty) as stock_qty --translation=`Stock Quantity` --semi=`last`
   ,sum(stock.qty * stock.price) as stock_amount --translation=`Stock Amount` --semi=`last`
   FROM db.stock_daily stock
   LEFT JOIN db.stores stores ON stock.store = stores.id
   LEFT JOIN calendar times ON stock.day_d = times.day_d

The measure shows its usual aggregate, but only over the rows of the **last
day with data** inside the period of the cell. The period is the finest
calendar level on the axes of the pivot table (by :tag:`date`: day, week,
month, quarter, year); without a calendar level on the axes it is the whole
range left by the date filters and slicers.

.. list-table::
   :header-rows: 1
   :widths: 35 65

   * - Pivot table
     - What ``Stock Quantity`` (``--semi=`last```) shows
   * - Months on rows
     - the stock at the last day of each month; the **total** is the stock at
       the last day of the whole range (December 31), not the sum of the months
   * - Year in the report filter, stores on rows
     - the stock of every store at December 31 of that year; the total is the
       sum over the stores at that date
   * - Days on rows
     - the ordinary sum for the day (the day is the period)
   * - No calendar level, no date filter
     - the stock at the last day that has data
   * - ``--semi=`first```
     - the same for the first day of the period

Rules:

- The values are ``last`` and ``first``; the tag goes on a measure only.
- The measure group must be joined to the calendar (the source with
  :tag:`date` levels) by a single equality ``fact.column = calendar.column``
  — the same requirement as for :tag:`offset`.
- The aggregate is any (``sum``, ``count``, ``avg``, ``max``); it is applied
  to the rows of the chosen day.
- Sums over the non-calendar dimensions are correct: the stock of the chain
  is the sum of the stores at the same date. The calendar subtotals (the year
  with months on rows) are the value at the last day of the year, **not** the
  sum of the months.
- Combines with :tag:`offset` and with :tag:`exclude` of non-calendar sources
  on the same line: ``--semi=`last` --offset=`-1 year``` is the stock at the
  end of the same month a year ago.

What the tag does inside
^^^^^^^^^^^^^^^^^^^^^^^^

A tag is a shortcut for the cube you could write by hand. Before parsing, the
server moves the tagged measures into a copy of the measure group — a second
``--olap_source`` named ``Sales__offset_m1y`` / ``Sales__excl_Models`` with the
fact aliased ``sales__offset_m1y`` — and rewrites its joins: the calendar join
gets the shift (``ON (sales__offset_m1y.date_sale + INTERVAL '1 year') =
times.day_str`` in DuckDB, ``addYears(...)`` in ClickHouse, ``DATEADD`` in
Snowflake, ...), the joins to excluded sources are dropped. Everything else —
other joins, ``--olap_drillthrough``, the source's Jinja, roles — is copied.
The copy is an ordinary measure group: the per-group queries are joined with
``FULL JOIN`` as described in `Combining measures from different groups
(FULL JOIN)`_, so filters, row-level security, the cache and the two-stage SQL
form work unchanged. The copy is not visible in Excel; the generated SQL is in
the log with ``WRITE_LOG`` and on the Preview tab of the Cubes page. The
hand-written form (``Sales last year`` source with a Jinja date shift, the
``Sales all products`` source) still works and is what the tags expand to.

``--semi`` makes no copy: it works inside the SQL of the measure group. In
the inner query (the fact rows with their joins, before ``GROUP BY``) every
column of the measure gets a twin per calendar level on the axes, computed
with a window over the rows left after ``WHERE`` — so date filters and slicers
are respected::

   CASE WHEN stock.day_d = max(stock.day_d) OVER (PARTITION BY times.year_str, times.month_str)
        THEN stock.qty END as stock_qty__semi_last_2

The partition is cumulative — the expressions of the calendar levels on the
axes from the coarsest down to this one (the same expressions that stand
before ``NAME_GR`` in the inner query). Plus one twin with ``OVER ()`` for
the totals (``stock_qty__semi_last_all``; ``first`` uses ``min`` and the
``__semi_first_`` twins). The outer aggregate picks the twin by the grouping
set of the row: ``CASE WHEN grouping(TIMES_MONTH_STR_GR)=0 THEN
sum(stock_qty__semi_last_2) … ELSE sum(stock_qty__semi_last_all) END``. With
``--offset`` / ``--exclude`` on the same line the tag travels with the measure
into the copy.

Limits
^^^^^^

- Interval form, date types: in BigQuery the shifted column must be of type
  ``DATE`` (``TIMESTAMP`` / ``DATETIME`` — use a key column); in Databricks
  ``date_add`` / ``add_months`` return ``DATE``, so a ``TIMESTAMP`` fact column
  loses its time part (use a key column).
- The interval join compares an expression (``date + 1 year``) with the
  calendar key: the fact gets no partition pruning, and the two-stage SQL form
  falls back to the classic form for the copy. The key-column form keeps an
  equality join — prefer it on large facts.
- Without a calendar level the measure is an empty cell, like any measure
  of a group with no rows (:ref:`cube_empty_cells`).
- "No calendar level in the query" means no level marked :tag:`date`; an
  unmarked level of the same hierarchy does not count — mark every level of
  the calendar hierarchy (the syntax checker warns about the unmarked ones,
  ``CHK_DATE_HIERARCHY_UNTAGGED``): with ``--semi`` an unmarked day level on
  the axes shows the value only on the last day of the month and an empty
  cell on the other days.
- Copied source Jinja: only ``alias.`` references are rewritten
  (``sales.`` becomes ``sales__offset_m1y.``); scripts reading
  ``context.sql.sources["sales"]`` do not apply to the copy. A ``replace``
  anchored on the ``FROM db.sales sales`` text is worse than inert: in the
  copy that text is found as a *prefix* of the renamed alias
  (``sales__offset_m1y``), the replace fires halfway and breaks the copy's
  SQL. Anchor such a replace on ``FROM db.sales `` **without the alias** —
  e.g. row-level security as a filtered subquery,
  ``replace("FROM db.sales ", "FROM (SELECT * FROM db.sales WHERE store_id IN
  (SELECT store_id FROM db.user_stores WHERE login = " ~ context.user.sql ~
  ")) ")`` — the alias stays outside the replaced text, so the same script
  works for the source and for its copies. For row-level security itself no
  script is needed: describe the mapping table as a dimension and filter its
  login field (:ref:`access_filters_user`) — the copies keep that join.
- An access filter on a dimension does not restrict a measure that excludes
  **that** dimension: the copy has no join to it. Give the rights through a
  table joined to the measure source instead (:ref:`access_filters_user`).
- ``alias.`` is also rewritten inside string literals of the copy's SQL.
- Drillthrough on a visible :tag:`exclude` measure works when the excluded
  dimension is not on the cell's axes or filters; with the dimension in the
  cell the detail query fails (engine limitation of unrelated sources) — keep
  the denominator hidden and expose the share as a calculated field (the usual
  pattern above).
- A cube built from one denormalized table, where the measure source and a
  ``one-table`` dimension source share the alias, cannot use the tags: give the
  dimension source its own alias.
- ``--semi``: the "last day with data" is found once for the measure group
  under the current filters, not per member of the other dimensions. For
  daily snapshots this makes no difference; for sparse events (a price that
  changes once a quarter) a store or product without a row at that day is
  empty — keep a daily snapshot or expand the table over the calendar.
- ``--semi``: drillthrough on the measure returns the rows of the whole period
  of the cell, not only of the last day.
- ``--semi``: the measure group stays in the classic SQL form (the window needs
  the fact rows); the two-stage form is not used for it.
- ``--semi``: ``count(*)`` and other measures without an ``alias.column``
  reference get no twin and are aggregated over the whole period (a warning
  in the log).
- ``--semi``: the fact's date column (the left side of the calendar join)
  must be at day granularity — a ``DATE`` or a day-truncated value; with a
  ``DateTime`` and several snapshots per day "the last day" becomes the last
  moment.
- ``--semi`` cannot be combined with ``--exclude`` of the calendar source (the
  copy would have no join to take the date from); ``--exclude`` of other
  sources is fine.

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

.. _cube_user_roles:

User roles
----------

User roles control access to cube data.

Example:

.. code-block:: sql

   --olap_user_role
   --olap_user_groups
   finance_users
   --olap_calculated_fields_visible
   all
   --olap_measures_visible
   sales_sum
   --olap_dimensions_visible
   region, store
   --olap_access_filters
   region in (`EU`, `NA`)
   store in (`Downtown North`, `Downtown South`)

The ``olap_user_role`` tag marks the beginning of a role definition; multiple roles can be defined.
Under ``olap_user_groups``, list the user groups that belong to this role.
Under the ``..._visible`` tags, list the measure groups, dimensions, individual measures, or dimension attributes visible to this role.
Under ``olap_access_filters``, define the row-level filters applied to this role.

Every role block must contain **all five directives**, even when a list is
empty or ``all`` — a block with a missing directive crashes cube processing.
The order of the directives inside the block is free, with one exception:
``--olap_access_filters`` must come **last** — its value is read to the end
of the role block, so any directive placed below it would be misread as a
filter line.

A PivotTable filter, a slicer or a saved workbook may select a member that the
role's filters exclude; such a selection yields an empty result, as in Analysis
Services — the grid shows no rows and a zero total, without an error.

Each filter occupies its own line and has one of two forms:
``<alias> in ('value1', 'value2')`` — the role sees **only** the listed values,
or ``<alias> not in ('value1', 'value2')`` — the role sees everything **except**
the listed values. The ``in`` / ``not in`` operator is case-insensitive
(``IN`` and ``NOT IN`` work too). Each value is a quoted string constant and
is taken exactly as written — parentheses, commas and spaces inside the quotes
are part of the value; write an apostrophe doubled, as in SQL:
``'O''Brien'``. Lines starting with ``--`` inside the block are treated as
comments and skipped. A line that does not match these forms stops the cube
from loading with an error naming the line — a silently dropped or distorted
filter would widen access beyond what the role allows.
The name to the left of ``in`` is the field's **alias** from the cube's SELECT section —
the name after ``AS`` (or, when the field has no ``AS``, the expression itself with dots
replaced by underscores: ``t.store_name`` becomes ``t_store_name``). Applying the
filter is case-insensitive, but write the alias in the same case as in the SELECT
section anyway: the automatic inclusion of a filtered field that is not listed
under ``..._visible`` matches the alias case-sensitively. Display names assigned
with ``--translation`` cannot be used here.

To filter by several fields in one role, put each filter on its own line. Unlike the
``..._visible`` tags, the lines are **not** separated by commas — inside this block commas
only separate the values of one ``in (...)`` list. Filters on different fields are combined with AND
(a row must satisfy all of them), while the values inside one ``in (...)`` list are
alternatives (OR). Listing the same field again — on another line, or in another role the
user belongs to — adds its values to the allowed set for ``in`` filters, and to the
excluded set for ``not in`` filters. A field referenced in an access
filter is always included in the cube for that role, even if it is not listed under
``--olap_dimensions_visible``.

Access filters are a security boundary: the server adds them to the ``WHERE``
clause of every SQL query it builds for the cube — regular pivot queries,
filter member lists, Keep Only / Hide probes and drillthrough. When a query
also filters the same field explicitly, the two conditions are intersected,
so no MDX query (including a hand-crafted one) can return rows outside the
role's allowed set; values excluded with ``not in`` never appear in results
or filter dropdowns. If a user belongs to several roles, their filters are
combined: the union of the allowed values, and the union of the excluded
values. Combining ``in`` and ``not in`` on the same field applies both
conditions (the allowed list minus the excluded values).

A filter restricts a measure group when the group's source is joined to the
source of the filter's field — directly or through other sources
(``Sales`` → ``Stores`` → ``Regions``). A measure group with no such join is
**not restricted** by the filter: for a role filtered by region, a plan table
joined only to products shows its totals for all regions. Join the measure
source to the source of the field, or keep the measure group out of the
role's ``--olap_measures_visible`` list. The syntax check
(:ref:`validation_debugging`) reports every such filter and measure group as
a warning.

A filter names a field that is **not a level of a hierarchy**. To restrict a
role by a column that is also a level of a hierarchy — the city inside
``Geography`` — add the same column to the cube once more as a separate field
and name that field in the filter:

.. code-block:: sql

   --olap_dimensions
    stores.region as stores_region --hierarchy=`Geography` --translation=`Region`
   ,stores.city   as stores_city   --hierarchy=`Geography` --translation=`City`
   ,stores.city   as access_city   --translation=`City (access)` --hide

   --olap_access_filters
   access_city in (`Almaty`, `Astana`)

The role then sees these two cities in every query, whatever the user selects
in ``Geography`` — in PivotTables, filter lists and drill-through. The
:tag:`hide` tag keeps the extra field out of the field list in Excel. A filter
that names a level of a hierarchy with two or more levels stops the cube from
loading for that role with an error naming the field; the syntax check
(:ref:`validation_debugging`) reports the same line.

.. _access_filters_user:

Row-level security from a warehouse table
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

When the rows a user may see are listed in a warehouse table — a
"login → store" or "login → product group" mapping that changes without
editing the cube — describe that table in the cube as a dimension with a
**login** field, join it, and filter the login by the connected user:

.. code-block:: sql
   :force:

   --olap_source Stores
   SELECT
   --olap_dimensions
    stores.name as stores_name --translation=`Store`
   FROM db.stores stores
   LEFT JOIN db.user_stores acl ON stores.id = acl.store_id

   --olap_source Access
   SELECT
   --olap_dimensions
    acl.login as acl_login --translation=`Login` --hide
   FROM db.user_stores acl

   --olap_user_role
   --olap_user_groups
   store_managers
   ...
   --olap_access_filters
   acl_login in ({{ context.user.sql }})

``{{ context.user.sql }}`` written as a filter value stands for the login of
the connected user — the same name as in :doc:`jinja` scripts. Everything else
is the ordinary access filter described above: the filter is on a field of the
cube, so the server joins the mapping table wherever a path to it exists and
adds ``acl.login = '<login>'`` to the query. This is the model of Analysis
Services, where dimension security is an allowed set on a dimension attribute
tied to ``UserName()``.

Writing the value:

- no quotes around ``{{ context.user.sql }}`` — in quotes it would be a
  literal text, and such a line stops the cube from loading;
- it is the only substitution: the filter line is not rendered as a Jinja
  template, any other ``{{ … }}`` or ``{% … %}`` stops the cube from loading;
- it can stand next to ordinary values:
  ``acl_login in ({{ context.user.sql }}, `service`)`` — with more than one
  login in the list, join the mapping table as ``many-to-many`` (see below);
- the login is substituted as the server knows the connected user — the same
  value as ``context.user.name`` in scripts — and the warehouse compares it
  with the table as an ordinary string. Keep the logins in the table in
  exactly that form, letter case included: a login that differs only in case
  matches no rows;
- a cube with such a filter is refused to a connection without a user name.

Where to join the mapping table — choose **one** place:

.. list-table::
   :header-rows: 1
   :widths: 34 33 33

   * -
     - Joined to the dimension (as above)
     - Joined to each measure source by its key
   * - Filter dropdowns and slicers of that dimension
     - show only the allowed members
     - show all members; data only for the allowed ones
   * - Measure groups covered
     - every group joined to that dimension
     - each group needs its own ``LEFT JOIN``
   * - Measures with :tag:`exclude` of that dimension
     - are **not** restricted: the copy drops the join to the dimension and
       the path to the mapping table with it
     - stay restricted: the join to the mapping table is kept
   * - Two-stage SQL form (:ref:`sql_form_two_stage`)
     - the source falls back to the classic form (a dictionary of a
       dictionary)
     - works: the restriction becomes a condition on the fact key in stage 1

Join to the dimension by default; join to the measure sources when the cube
relies on pre-aggregates and the two-stage form, or when a measure excludes
the very dimension the rights are given by. Do not join in both places — the
table would enter the query twice under one alias.

Rules worth knowing:

- Mark the login field with ``--hide``: it is a technical field, and a field
  used in an access filter is otherwise added to the role's field list.
- With a plain ``LEFT JOIN`` every key must reach the query **once**: the
  mapping table has to be unique by the pair "login, key", and the filter has
  to allow a single login. A duplicate row, or a key granted to two of the
  logins listed in the filter, doubles the fact rows and the totals. If
  either is possible, add ``--relationship=`many-to-many``` to the join: the
  table is read through ``SELECT DISTINCT``. Such a join keeps the source in
  the classic SQL form.
- A measure group with no join path to the mapping table is not restricted,
  as with any access filter.
- Results are cached per user — the login is part of the SQL text — so a
  change in the mapping table takes effect when the cached results expire or
  on Refresh, like any other change of warehouse data.

Do not confuse the two visibility mechanisms: the ``--hide`` tag hides a field
**globally**, for everyone (typically a helper measure used only inside calculated
fields), whereas the ``..._visible`` tags control visibility **per role** — each role
sees only the measures, dimensions and attributes listed for it.

Where the groups come from
^^^^^^^^^^^^^^^^^^^^^^^^^^

The names under ``--olap_user_groups`` are matched against the connecting
user's **group list**, and that list depends on how the user authenticated:

- **Local users** (:confval:`USERS` in ``settings.json``, managed on the
  Users page of the admin console): the groups are exactly what
  :confval:`USER_GROUPS` assigns to the user name. A local user with no
  entry there has no groups — and matches no role.
- **Domain users** (Windows SSO through IIS, a Kerberos/LDAP front, or
  Basic authentication checked against the directory): the groups are the
  user's **Active Directory / LDAP group names** as defined in the domain.
  Which domain users may connect at all is controlled separately by
  ``access_groups`` in :confval:`CREDENTIAL_ACTIVE_DIRECTORY`.
- **OAuth tokens** (MCP clients and agents) carry no groups of their own:
  the token resolves back to the local or domain account it was issued to,
  and the groups come from :confval:`USER_GROUPS` or the directory exactly
  as above. The same applies to users impersonated through
  ``X-Effective-User`` (:ref:`mcp_effective_user`).

One cube definition therefore works unchanged for all authentication
sources — a role lists group names, not user names, and the same group name
(say ``finance_users``) can exist both as an AD group and in
``USER_GROUPS`` entries of local accounts.

Several roles, and users that match none
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

A role applies to a user when at least one of its ``--olap_user_groups``
names is among the user's groups. When several roles apply, they work as
**one role with all their lines together**:

- the visible measures, dimensions and calculated fields are the union of
  the roles' lists;
- ``in`` filters on the same field add up to a larger allowed set, and
  ``not in`` filters add up to a larger excluded set;
- ``in`` and ``not in`` on the same field apply together (the allowed list
  minus the excluded values);
- filters on **different fields** are combined with AND, exactly as inside
  one role: a user in a role filtered by region and in a role filtered by
  product sees only the rows of that region *and* that product;
- a role **without filters does not lift** the filters of another role: a
  user in an unfiltered role and in a role filtered by region sees only that
  region. Give the full view to users who belong to no filtered role;
- a filter by the connected user (:ref:`access_filters_user`) follows the
  same rules — it is an ordinary filter whose value is the login.

There is **no default role**. As soon as a cube contains at least one
``--olap_user_role`` block, a user whose groups match none of the blocks is
refused with *"User does not have access to the cube"*. A cube with no role
blocks at all is open in full to every authenticated user. To give
"everyone else" a baseline view, add a catch-all role for a group all users
share (for example the access group that lets them onto the server):

.. code-block:: sql

   --olap_user_role
   --olap_user_groups
   olap_users
   --olap_calculated_fields_visible
   all
   --olap_measures_visible
   Sales
   --olap_dimensions_visible
   all
   --olap_access_filters

(An empty ``--olap_access_filters`` block is valid — the role sees the
listed fields with no row restriction.)

Typical schemes
^^^^^^^^^^^^^^^

**By region** — everyone sees the same fields, each sales group only its
rows; filters on different fields combine with AND, so a role can be
narrowed by region *and* channel:

.. code-block:: sql

   --olap_user_role
   --olap_user_groups
   sales_eu
   --olap_calculated_fields_visible
   all
   --olap_measures_visible
   all
   --olap_dimensions_visible
   all
   --olap_access_filters
   regions_name in (`EU`)

**By department** — a shared dimension carries the org structure and each
division role filters on its own value, while management matches a role
with no filters and belongs to no division group. A user in two division
groups sees the union of the two divisions' rows.

**Everything except salaries** — row filters do not help here; use the
visibility lists instead. Keep the sensitive measures in their own measure
group (for example ``Payroll``) and list the permitted sources explicitly
for the broad role, while the narrow role gets ``all``:

.. code-block:: sql

   --olap_user_role
   --olap_user_groups
   olap_users
   --olap_calculated_fields_visible
   all
   --olap_measures_visible
   Sales, Stock
   --olap_dimensions_visible
   all
   --olap_access_filters

   --olap_user_role
   --olap_user_groups
   hr_payroll
   --olap_calculated_fields_visible
   all
   --olap_measures_visible
   all
   --olap_dimensions_visible
   all
   --olap_access_filters

A ``..._visible`` list may name whole sources (``Sales``) or individual
field aliases — listing a source makes all of its fields visible.

Checking that a role works
^^^^^^^^^^^^^^^^^^^^^^^^^^

Verify row-level security as the restricted user, not as yourself:

- **In Excel** — connect with the test user's credentials and open a filter
  dropdown on the protected dimension: values outside the role's allowed
  set must not appear at all (the server filters member lists, Keep Only /
  Hide probes and drillthrough with the same conditions, not only the
  numbers).
- **In the log** — set :confval:`WRITE_LOG` to ``true`` and look at the
  generated SQL for the user's query: the role's conditions must be present
  in the ``WHERE`` clause of every measure-group query. This is the
  ground truth of what the warehouse was actually asked.
- **Over MCP** — call ``describe_cube`` as the user: it returns the cube as
  that role sees it — hidden fields are absent, and the sample values of
  dimension levels respect the access filters (see :ref:`mcp_semantics`).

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

.. _sql_generation_logic:

SQL generation logic
--------------------

In short, XLTable works as follows: when a user selects fields in an Excel PivotTable, Excel sends an MDX query to the OLAP server. The server parses the MDX and, based on the cube's definition, generates several SQL queries to the database. To build efficient OLAP cubes, it is essential to understand how these SQL queries are constructed.

When a user selects fields in Excel:

1. Excel sends an MDX query
2. XLTable interprets selected measures and dimensions
3. SQL is generated only for selected elements
4. Queries are executed in the database
5. Results are returned to Excel Pivot Table

If multiple measure groups exist:

- SQL is generated per group
- results are merged using FULL JOIN
- shared dimension attributes are used as join keys

Put simply, SQL generation follows a basic principle: the queries executed are exactly what is defined in the cube metadata.
Enable logging in settings.json → WRITE_LOG to inspect generated SQL.

.. _sql_form_two_stage:

Two-stage SQL form (pre-aggregation friendly)
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

With ``"SQL_FORM": "two_stage"`` in ``settings.json`` (see
:confval:`SQL_FORM`) the query for a measure group is built in two stages:

1. **Fact table only.** The fact table is filtered by its own columns and
   aggregated by the dimension keys it holds (``sales.store_id``,
   ``sales.date``), plus the flags of measure conditions (``FILTER
   (WHERE …)`` / ``sumIf``). No dimension table is joined here. A filter on
   a dimension attribute ("Region = EU") becomes a list of dimension keys
   in the fact query: ``sales.store_id IN (12, 17, 43, …)``. XLTable gets
   the keys with a small separate query on the dimension table; that query
   goes through the shared SQL cache. Lists longer than
   :confval:`FILTER_KEY_LIST_MAX` are written as a subquery instead.
   Fact rows whose key has no row in the dimension table, and rows with a
   ``NULL`` key, belong to the empty member of the field, the same as in
   the legacy form; when a filter or an access role admits the empty
   member, the key list is written inverted (``NOT IN`` the keys that do
   not pass), so such rows keep counting.
2. **Names.** The dimension tables of the fields placed on the PivotTable
   axes are joined to the aggregated result to add their names, and the
   usual grouping (subtotals, grand total) is computed over the partial
   aggregates.

The PivotTable shows the same numbers as with the legacy form. The
difference is where the work happens: the database reads the fact table
once, without joins and without casting keys to strings, and its own
pre-aggregates can serve stage 1.

**Choosing the form per cube.** :confval:`SQL_FORM` and :confval:`FILTER_MODE`
in ``settings.json`` apply to the whole server. A cube definition can override
them for itself with the cube-level tags :tag:`sql_form` and
:tag:`filter_mode`, canonically placed in the ``--olap_cube`` block:

.. code-block:: sql

   --olap_cube
   --sql_form=`two_stage` --filter_mode=`join_name`

Cubes with and without pre-aggregates — or with pre-aggregates built for
different filter strategies — can then share one server, each using the SQL
form it was tuned for. A tag with an unknown value is reported by the syntax
check and ignored: the server setting applies.

**Which measures work in this form.** Stage 2 re-aggregates the partial
results of stage 1, so a measure must be re-aggregatable:

.. list-table::
   :header-rows: 1
   :widths: 40 60

   * - Measure
     - Two-stage form
   * - ``sum(x)``, ``count(*)``, ``count(x)``, ``min(x)``, ``max(x)``
     - yes
   * - the same with a condition — ``sum(x) FILTER (WHERE c)``, ``sumIf(x, c)``,
       ``sum(case when c then x end)``
     - yes; the condition becomes a flag column of stage 1
   * - ``avg(x)``
     - no — define it as a calculated field ``sum(x) / count(x)`` instead
   * - ``count(distinct x)``, ``uniq(x)``, approximate distinct counts
     - no
   * - window functions, expressions over several aggregates (``sum(a) / sum(b)``)
     - no — use a calculated field
   * - a measure that refers to a dimension table column
     - no

When a query touches a measure that is not re-aggregatable, or a measure
group that cannot be split (a dimension joined through another dimension,
a join without an equality on keys, a dimension attribute placed on an
axis whose expression refers to two tables), that measure group is
generated in the legacy form for that query — automatically, nothing to
configure. The same automatic fallback applies in ``key_list`` mode to a
filtered dimension table where one key maps to several rows (the legacy
form multiplies fact rows through such a join, a key list cannot), and to
a filter that admits the empty member when the key list cannot be built
(a composite join key, more than :confval:`FILTER_KEY_LIST_MAX` keys).
The reason is written to the log when ``WRITE_LOG`` is on.

Slicer queries that check which tiles have data (member list plus a
measure) follow the same rules and use the two-stage form. Lists of filter
values without a measure read the dimension table only and are not affected.

**Pre-aggregates that stage 1 can use.** Stage 1 groups the fact table
by its *keys* and, by default, filters it by key lists
(:confval:`FILTER_MODE` ``key_list``). A ClickHouse projection or a
StarRocks materialized view is then used when it is built **over the fact
table alone** and contains every fact column that stage 1 groups or
filters by: the dimension keys of the fields that are placed on axes or
in filters, the fact columns used directly as levels (day, week, flags)
and the aggregated measure columns. A pre-aggregate that joins dimension
tables and stores their names instead of the keys is not matched in this
mode (StarRocks requires the query to join exactly the same tables;
ClickHouse projections cannot join at all). In short: build
pre-aggregates by fact keys, and let XLTable add the names.

If your StarRocks materialized views are built as "fact joined with
dimensions" and store attribute names, switch to :confval:`FILTER_MODE`
``join_name``: the dimension tables used in the PivotTable filters and on
its axes are joined inside stage 1 exactly as in the cube, stage 1 groups
by the attributes themselves, and the view is matched when the filters and
axes together cover every dimension the view joins. No fact keys are
needed in such a view.

If such views store the *ids* of the attributes instead of their names,
mark the attributes with the :tag:`key` tag — see :ref:`level_keys`.

.. _level_keys:

Level ids for StarRocks materialized views: ``--key``
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

A StarRocks materialized view built as "fact joined with dimensions" is
smaller and faster to build when it stores the ids of the attributes
(``category_id``, ``city_id``) instead of their names. The :tag:`key` tag
tells XLTable which column holds the id of a dimension attribute:

.. code-block:: sql

   --olap_source Products
   SELECT
   --olap_dimensions
    products.category_name    as products_category    --hierarchy=`Products` --translation=`Category`    --key=`products.category_id`
   ,products.subcategory_name as products_subcategory --hierarchy=`Products` --translation=`Subcategory` --key=`products.subcategory_id`
   FROM db.products products

   --olap_source Stores
   SELECT
   --olap_dimensions
    stores.city_name as stores_city --translation=`City` --key=`stores.city_id`
   FROM db.stores stores

In the two-stage form a dimension marked this way is joined to the fact
table in stage 1 exactly as written in the cube, and stage 1 groups and
filters by the ids. For ``Category`` in rows with a filter ``City = Paris``
stage 1 is:

.. code-block:: sql

   SELECT products.category_id, sum(sales.amount)
   FROM db.sales sales
   LEFT JOIN db.products products ON sales.product_id = products.id
   LEFT JOIN db.stores stores ON sales.store_id = stores.id
   WHERE stores.city_id IN (17)
   GROUP BY products.category_id

Stage 2 adds the names: the dimension table, collapsed to one row per id, is
joined to the aggregated result. StarRocks answers stage 1 from the
materialized view on its own; XLTable does not need to know which views
exist.

**When a dimension goes by ids.** There is no setting to switch on. The
decision is made for every query and for every dimension table, in the
two-stage form with either :confval:`FILTER_MODE`:

- a dimension goes by ids when every field of it used in the PivotTable — on
  the axes and in the filters — has the tag. The lowest level needs the tag
  too if reports use it;
- if at least one of its fields in the PivotTable has no tag, that dimension
  follows :confval:`FILTER_MODE` as before; the other dimensions of the same
  query still go by ids;
- a cube without the tag generates the same SQL as before.

**Filters.** Selected items become a list of ids of the deepest level the
filter touches: ``Category = Dairy`` is ``products.category_id IN (7)``,
``Dairy > Cheese`` is ``products.subcategory_id IN (71)``. XLTable gets the
ids with one small query on the dimension table per filter; the query goes
through the shared SQL cache. A PivotTable without filters on a dimension
sends no extra queries for it. Label Filters and items picked by Value
Filters or Top 10 on the first field of an axis work the same way. An access
filter with ``not in`` is written as ``id NOT IN (…) OR id IS NULL``, so
fact rows with no row in the dimension table keep counting, and the view is
still used. A list longer than :confval:`FILTER_KEY_LIST_MAX` is written as
a subquery on the dimension table; StarRocks does not use a materialized
view for such a query.

The dimension follows :confval:`FILTER_MODE` instead when:

- a Value Filter or Top 10 is set on the second or a deeper field of an axis
  and both fields belong to this dimension (the filter selects pairs of
  items);
- the query is a slicer query that checks which tiles have data.

**Requirements on the dimension table.** XLTable does not check them:

- **One id — one value, in the whole table.** The id must identify the value
  of the field by itself, not within its parent: a month number 1–12 that
  repeats in every year is not an id of a month, ``202401`` is. When two
  values share an id, a filter by one of them admits the rows of both —
  **including an access filter**: a role that hides region ``North`` shows
  its rows if ``North`` and another region have the same id. On an axis the
  whole amount of such an id is shown under the first of its names; the
  grand total is correct.
- **Ids are not empty.** On an axis, the amount of a dimension row with an
  empty id is shown under the empty item — together with the upper levels of
  the same dimension placed on the axis; the grand total is correct. Under a
  filter such a row is detected and the measure group is generated in the
  legacy form for that query.
- **The join key of the dimension table is unique** — a primary or a unique
  key.

**Requirements on the materialized view.**

- It is built from the fact table and the dimension tables themselves, with
  the joins written as in the cube and in the same order. A view built on
  top of another view is not used for a query to the fact table.
- It groups by the id of every level that reports use: StarRocks does not
  know that a subcategory determines its category. Names are not needed.
- A measure in the view is the same function over the same expression as in
  the cube (``sum(sales.amount)``). The column of a measure condition
  (``FILTER (WHERE …)``) is one of the grouping columns of the view.
- Declare ``foreign_key_constraints`` on the fact table for every dimension
  table, and a primary or a unique key on the dimension tables. StarRocks
  then uses the view for a PivotTable that touches any part of its
  dimensions; without the constraints — only when the query joins all of
  them.
- When the fact source of the cube is a database view over a single table,
  StarRocks uses the materialized view for a part of its dimensions only
  with ``enable_view_based_mv_rewrite = false``. Check ``EXPLAIN`` of a query
  with one dimension.

Verified on StarRocks 4.1.3 and 4.1.4.

**Other databases.** The tag is meant for StarRocks. Do not set it on
ClickHouse: projections cannot join dimension tables, so a query that joins
them in stage 1 is not served by a projection — keep the default
``key_list`` there, with projections built by fact keys. On other databases
the tag brings no gain unless their pre-aggregates are matched to a query
that joins dimension tables.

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

