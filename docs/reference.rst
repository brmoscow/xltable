Cube definition reference
=========================

This section provides technical reference information for cube definitions:
the SQL tags and a complete unified example.

It is intended for developers working with cube definitions. Server
configuration parameters are documented separately — see :doc:`settings`.

------------------------------------------------------------

.. _sql_tags:

SQL tags
--------

XLTable defines OLAP cubes using SQL scripts.

In addition to standard SQL syntax, cube definitions include special
inline tags embedded inside SQL comments. These tags act as keywords
that provide metadata and behavioral instructions for the XLTable engine.

SQL tags are not executed by the database.
They are parsed by XLTable before query execution and used to define:

- cube properties
- dimensions and measures
- security rules
- execution behavior
- metadata and configuration

This approach allows keeping cube definitions fully SQL-based
while extending them with OLAP semantics.

General usage
^^^^^^^^^^^^^

Tags are embedded directly into SQL scripts using comments.
During processing, XLTable reads these tags and builds
the OLAP cube structure based on them.

Before parsing, every backtick in the definition is replaced with a single
quote, so `` ` `` and ``'`` are equivalent everywhere — in tag values and in
the SQL itself. Write string literals with backticks (`` `2024` `` instead of
``'2024'``): a definition without single quotes can be inserted into the
``olap_definition`` table without doubling every quote. See
:ref:`cube_backtick_literals`. The same substitution means identifiers can
only be quoted with double quotes, never with backticks.

Tag reference
^^^^^^^^^^^^^

Every tag below has its own anchor — hover over a name and use the ¶ link
to share a direct reference to it.

.. tag:: definition_check_on

   When present in the cube definition, enforces mandatory syntax validation
   of the cube definition before connecting to data.
   If validation reports an error-severity finding, the connection is not
   established and an error is returned; warnings are only reported and do
   not block the cube.

   Example — the tag occupies a line of its own, anywhere in the definition:

   .. code-block:: sql

      --definition_check_on

.. tag:: description

   Business meaning of a single field, written for AI agents: what the value
   means, its units and any caveats. Shown by the MCP ``describe_cube`` tool
   (see :ref:`mcp_semantics`); Excel and the XMLA path ignore it entirely.
   It complements :tag:`translation`, which stays the short display name
   users see in a PivotTable.

   Syntax: ``--description=`Free text```

   Example:

   .. code-block:: sql

      sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`
          --description=`Revenue including VAT, in KZT`

.. tag:: filter_mode

   Cube-level override of the server-wide :confval:`FILTER_MODE` setting:
   how a filter on a dimension attribute reaches the fact table in the
   two-stage SQL form (see :ref:`sql_form_two_stage`). Canonical place —
   the ``--olap_cube`` block. Takes effect only when the two-stage form is
   active for the cube (via :confval:`SQL_FORM` or :tag:`sql_form`).

   Values: ``key_list`` | ``join_name``. An unknown value is reported by the
   syntax check as a warning and ignored — the server setting applies. If the
   tag appears more than once, the first one wins.

   Syntax: ``--filter_mode=`join_name```

   Example:

   .. code-block:: sql

      --olap_cube
      --sql_form=`two_stage` --filter_mode=`join_name`

.. tag:: filter_no_parents

   Placed on any level of a multi-level hierarchy, changes how the whole
   hierarchy is filtered: the ``WHERE`` clause contains only the selected
   member itself, without equality conditions on its parent levels.
   By default, selecting e.g. a quarter inside a Year → Quarter hierarchy
   produces ``year = '2024' AND quarter = 'Q2'``; with this tag only
   ``quarter = 'Q2'`` is generated.

   Enable it only on hierarchies where member values of every level are
   globally unique (do not repeat under different parents) — otherwise a
   filter would match same-named members under other parents.
   Typical use case: a child member moves between parents over time
   (a product changes category) and filtering by the parent path would
   cut off its history.

   Syntax: ``--filter_no_parents``

   Example — one tag on any level switches the whole hierarchy:

   .. code-block:: sql

      times.year as times_year --hierarchy=`Dates` --filter_no_parents
      times.quarter as times_quarter --hierarchy=`Dates`
      times.month as times_month --hierarchy=`Dates`

.. tag:: hide

   Hides a measure or dimension from the list of fields in Excel.

   Example — a helper measure used only inside calculated fields:

   .. code-block:: sql

      sum(sales.sum) as sales_sum_sum --translation=`Sales Amount` --hide

.. tag:: hierarchy

   After the tag, you must specify the name of the hierarchy to which the field belongs.
   Fields with the same hierarchy name will be grouped together in Excel.
   Allowed on dimension attributes only (measure groups have no hierarchies).

   Syntax: ``--hierarchy=`Hierarchy Name```

   Example — a Year → Quarter → Month hierarchy named ``Dates``:

   .. code-block:: sql

      times.year as times_year --hierarchy=`Dates` --translation=`Year`
      times.quarter as times_quarter --hierarchy=`Dates` --translation=`Quarter`
      times.month as times_month --hierarchy=`Dates` --translation=`Month`

.. tag:: olap_access_filters

   Marks the beginning of a block defining security filters for a specific user role.
   Each filter is written on its own line (no commas between lines) as
   ``<alias> in ('v1', 'v2')`` (only the listed values are visible) or
   ``<alias> not in ('v1', 'v2')`` (the listed values are hidden), where ``<alias>``
   is the field's alias from the cube's
   SELECT section (display names from :tag:`translation` cannot be used).
   The operator is case-insensitive; values are quoted string constants taken
   exactly as written (an apostrophe inside a value is doubled: ``'O''Brien'``);
   a line that does not match these forms stops the cube from loading with an
   error naming the line. The field is not a level of a hierarchy with two or
   more levels: for such a column add a separate field with the same
   expression and name it in the filter (:ref:`cube_user_roles`). Filters on
   different fields are combined with AND; the values of one list are alternatives (OR).
   The filters are enforced on every SQL query the server builds; an explicit
   filter on the same field in a query is intersected with the allowed values,
   and ``not in`` values never appear in results or filter dropdowns.
   How to verify the filters as the restricted user: :ref:`cube_user_roles`.

   A value can be the connected user: ``{{ context.user.sql }}`` written
   without quotes stands for the user's login (the only substitution allowed
   in this block). Put it on the login field of a rights table described in
   the cube as a dimension — see :ref:`access_filters_user`.

   Example:

   .. code-block:: sql
      :force:

      --olap_access_filters
      regions_name in (`North`, `South`)
      stores_name not in (`Test Store`)
      acl_login in ({{ context.user.sql }})

.. tag:: olap_ai_instructions

   Marks a cube-level block of free-form instructions for an AI agent
   querying this cube — conventions and caveats a correct answer depends on.
   The MCP ``describe_cube`` tool returns the text as written
   (see :ref:`mcp_semantics`); Excel and the XMLA path ignore the block.

   The block runs to the next ``--olap_*`` tag or to the end of the
   definition, so place it at the very end of the file. Lines starting with
   ``--`` inside the block are treated as comments and are not part of the
   text. If the tag appears more than once, the first non-empty block wins.

   Example:

   .. code-block:: sql

      --olap_ai_instructions
      Compare years only over completed months.
      "Revenue" always means Sales Amount, not Sales Quantity.

.. tag:: olap_calculated_fields

   Marks the beginning of a block containing the list of calculated fields. After the tag, you must specify the name of the folder calculated fields.
   An expression may reference measure aliases and aliases of other calculated
   fields (in any order of declaration); circular references are rejected.
   What an expression may contain, evaluation order, combining measure
   groups and typical examples (margin, share, year-over-year):
   :ref:`calculated_fields`.

   Example:

   .. code-block:: sql

      --olap_cube
      --olap_calculated_fields Calculated fields
       (sales_sum_sum / nullif(sales_sum_qty, 0)) as avg_price --translation=`Average Price`
      ,(avg_price * 1.2) as avg_price_vat --translation=`Average Price incl. VAT`

.. tag:: olap_calculated_fields_visible

   Marks the beginning of a block listing calculated fields available to a specific user role.
   The value is a comma-separated list of calculated field aliases, or ``all``.
   A measure-group or dimension source name may be listed too, making all of its
   fields visible.

   Example:

   .. code-block:: sql

      --olap_calculated_fields_visible
      all

.. tag:: olap_cube

   Marks the beginning of a block describing cube properties and metadata.

   Example — the cube-level block holds calculated fields and cube-level Jinja:

   .. code-block:: sql

      --olap_cube
      --olap_calculated_fields Calculated fields
      (sales_sum_sum / nullif(sales_sum_qty, 0)) as avg_price --translation=`Average Price`

.. tag:: olap_description

   Marks a cube-level block describing the cube for AI agents: what the data
   is, the grain (one row per what) and the questions the cube answers. The
   MCP ``list_cubes`` tool shows the first paragraph, ``describe_cube``
   returns the whole text (see :ref:`mcp_semantics`); Excel and the XMLA path
   ignore the block.

   The block runs to the next ``--olap_*`` tag or to the end of the
   definition, so place it at the very end of the file. Lines starting with
   ``--`` inside the block are treated as comments and are not part of the
   text — that is how :ref:`autogen <cube_autogen>` leaves an empty tag with
   a hint inside. If the tag appears more than once, the first non-empty
   block wins (so the empty autogen stub does not shadow a real description).

   Example:

   .. code-block:: sql

      --olap_description
      Sales fact cube, one row per sale line.

      Answers questions about revenue and quantity by store, model and period.

.. tag:: olap_dimensions

   Marks the beginning of a block listing dimension attributes.

   Example:

   .. code-block:: sql

      --olap_source Stores
      SELECT
      --olap_dimensions
       stores.id as store_id --translation=`Store ID`
      ,stores.name as stores_name --translation=`Store`
      FROM db.Stores stores

.. tag:: olap_dimensions_visible

   Marks the beginning of a block listing dimension attributes available to a specific user role.
   The value is a comma-separated list of attribute aliases, or ``all``.
   A dimension source name may be listed too, making all of its attributes visible.

   Example:

   .. code-block:: sql

      --olap_dimensions_visible
      regions_name, stores_name

.. tag:: olap_drillthrough

   Marks a block, inside an :tag:`olap_source` measure-group block, listing the
   detail columns returned when a user drills through a cell of that measure
   group in Excel. The value is a comma-separated list of field aliases or
   display names already defined in the cube. See :ref:`drillthrough`.

   Example:

   .. code-block:: sql

      --olap_drillthrough
      stores_name, models_name, times_day_str, sales_sum_qty

.. tag:: olap_jinja

   Marks the beginning of a block with Jinja template logic that modifies SQL scripts.

   Example — rewrite the generated SQL of the source (see :doc:`jinja`):

   .. code-block:: sql
      :force:

      --olap_jinja
      {{ sql_text | replace("salesly.date_sale", "addYears(salesly.date_sale, 1)") }}

.. tag:: olap_measures

   Marks the beginning of a block listing measures.

   Example:

   .. code-block:: sql

      --olap_source Sales
      SELECT
      --olap_measures
       sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity`
      ,sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`
      FROM db.Sales sales

.. tag:: olap_measures_visible

   Marks the beginning of a block listing measures available to a specific user role.
   The value is a comma-separated list of measure aliases, or ``all``.
   A measure-group source name may be listed too, making all of its measures visible.

   Example:

   .. code-block:: sql

      --olap_measures_visible
      sales_sum_qty, stock_sum_qty

.. tag:: olap_source

   Marks the beginning of a block defining the source dataset for measures or dimensions. After the tag, you must specify the name of the group of measures or dimension.

   Example — the value is the rest of the line, so names may contain spaces:

   .. code-block:: sql

      --olap_source Sales last year
      SELECT
      --olap_measures
       sum(salesly.qty) as salesly_sum_qty
      FROM db.Sales salesly

.. tag:: olap_translations

   Marks a block with the names of the cube's fields in another language.
   After the tag comes a two-letter language code; each line of the block is
   ``Name = Caption``, where ``Name`` is the value of :tag:`translation`
   (measure, calculated field, dimension attribute, hierarchy level), the
   value of :tag:`hierarchy` (multi-level hierarchy) or the name of a folder
   in the field list (the name after :tag:`olap_source` or
   :tag:`olap_calculated_fields`, or the value of :tag:`folder`). Write one
   block per language. Excel shows the captions — in the field list, in the
   PivotTable and in the column headers of a drillthrough sheet — to users
   whose Office display language matches the code; the names used in queries
   do not change, and a name missing from the block is shown as it is.
   See :ref:`cube_field_languages`.

   The block runs to the next ``--olap_*`` tag or to the end of the
   definition, so place it at the end of the file. Empty lines and lines
   starting with ``--`` are skipped. The tag is also read when written
   without the final ``s`` (``--olap_translation``).

   Do not confuse it with :tag:`translation`: ``--translation=`` next to a
   field sets the field's name, while this block gives that name captions
   in other languages.

   Syntax: ``--olap_translations <language code>``

   Example:

   .. code-block:: text

      --olap_translations en
      Сату сомасы = Sales Amount
      Дүкен = Store
      Күндер = Dates
      Сатылым = Sales

.. tag:: olap_user_groups

   Marks the beginning of a block listing security groups assigned to a user role.
   The value is a comma-separated list of group names.

   Example:

   .. code-block:: sql

      --olap_user_groups
      olap_users, finance_users

.. tag:: olap_user_role

   Marks the beginning of a block defining a user role. Where the matched
   groups come from, how several roles combine, typical schemes and how to
   verify a role: :ref:`cube_user_roles`.

   Example of a complete role block:

   .. code-block:: sql

      --olap_user_role
      --olap_user_groups
      olap_users
      --olap_calculated_fields_visible
      all
      --olap_measures_visible
      sales_sum_qty, stock_sum_qty
      --olap_dimensions_visible
      all
      --olap_access_filters
      regions_name in (`North`, `South`)

.. tag:: relationship

   Defines the join type for a ``LEFT JOIN`` clause within an :tag:`olap_source` block.
   Valid values:

   - ``many-to-many`` — join where the dimension table relates to multiple source rows.
   - ``one-table`` — all measures are in one table; dimension columns are selected directly without a join.
   - ``part-source`` — the ``LEFT JOIN`` is treated as part of the current ``olap_source`` block rather than a cross-source relationship.
     Use this to attach extra tables (CTEs, lookup tables) that belong to the same source and should not create a new join path to other sources.

   Syntax: ``--relationship=`value```

   Examples:

   .. code-block:: sql

      LEFT JOIN db.Managers managers ON sales.store_id = managers.store_id --relationship=`many-to-many`
      LEFT JOIN db.Sales sales --relationship=`one-table`
      LEFT JOIN db.Currencies curr ON sales.currency = curr.id --relationship=`part-source`

.. tag:: sql_form

   Cube-level override of the server-wide :confval:`SQL_FORM` setting: which
   shape of SQL is generated for this cube — ``legacy`` or the pre-aggregation
   friendly two-stage form (see :ref:`sql_form_two_stage`). Canonical place —
   the ``--olap_cube`` block. Lets cubes tuned for different pre-aggregate
   strategies share one server.

   Values: ``legacy`` | ``two_stage``. An unknown value is reported by the
   syntax check as a warning and ignored — the server setting applies. If the
   tag appears more than once, the first one wins.

   Syntax: ``--sql_form=`two_stage```

   Example — this cube uses the two-stage form even when the server default
   is ``legacy``:

   .. code-block:: sql

      --olap_cube
      --sql_form=`two_stage`

.. tag:: synonyms

   Alternative names of a field for AI agents — the words a person may use
   for it in a question. Returned by the MCP ``describe_cube`` tool
   (see :ref:`mcp_semantics`); Excel and the XMLA path ignore the tag. It
   complements :tag:`translation` (one display name for Excel) rather than
   replacing it.

   Syntax: ``--synonyms=`name1;name2;name3``` — items are separated by
   semicolons, surrounding spaces are trimmed.

   Example:

   .. code-block:: sql

      sum(sales.sum) as sales_sum_sum --translation=`Sales Amount`
          --synonyms=`revenue;turnover;sales`

.. tag:: translation

   Defines the localized name of a measure or dimension attribute displayed in Excel.
   The value must be unique within the cube — across measures, dimension
   attributes and calculated fields; a field without the tag is named by its
   alias. A cube in which two fields have the same name does not load: the
   error names it, and the syntax check reports the line.

   Syntax: ``--translation=`Display Name```

   Example:

   .. code-block:: sql

      stores.name as stores_name --translation=`Store`

.. tag:: folder

   Overrides the display folder for a field in the Excel field list.
   By default, fields are grouped under a folder named after their :tag:`olap_source`.
   Use this tag to place a field into a differently named folder.

   Syntax: ``--folder=`Folder Name```

   Example:

   .. code-block:: sql

      stores.name as stores_name --translation=`Store` --folder=`Distribution`

.. tag:: format

   Defines the display format of a measure in Excel Pivot Tables.
   The value follows the standard **Excel number format** syntax.
   A semicolon separates the positive and negative patterns: ``positive;negative``.
   The tag is also accepted on dimension attributes, but the format is not
   applied to them in Excel yet — only measure cells carry a format string.

   Syntax: ``--format=`format string```

   Example:

   .. code-block:: sql

      sum(sales.qty) as sales_sum_qty --format=`#,##0;-#,##0`

   .. list-table::
      :header-rows: 1
      :widths: 38 31 31

      * - Format string
        - Positive value
        - Negative value
      * - ``#,##0;-#,##0``
        - 1,234
        - -1,234
      * - ``#,##0.00;-#,##0.00``
        - 1,234.56
        - -1,234.56
      * - ``#,##0.0;-#,##0.0``
        - 1,234.6
        - -1,234.6
      * - ``0%``
        - 56%
        - -56%
      * - ``0.0%``
        - 56.3%
        - -56.3%
      * - ``0.00%``
        - 56.34%
        - -56.34%
      * - ``#,##0;(#,##0)``
        - 1,234
        - (1,234)
      * - ``#,##0.00;(#,##0.00)``
        - 1,234.56
        - (1,234.56)

   The format string is stored in the cube definition and applied by Excel
   when the field is placed on a Pivot Table. Leaving the tag out lets
   Excel apply its default general format.

.. tag:: date

   Marks a level of the date hierarchy as the calendar level of the given
   grain (``year``, ``quarter``, ``month``, ``week``, ``day``). All ``--date``
   levels of a cube belong to one hierarchy; the ``FROM`` alias of that source
   is the calendar alias used by :tag:`offset`. See :ref:`smart_measures`.

   Syntax: ``--date=`month```

   Example:

   .. code-block:: sql

      times.month_str as times_month_str --hierarchy=`Dates` --translation=`Month` --date=`month`

.. tag:: offset

   On a measure: the same measure for the period shifted back by an interval
   (``-1 year``, ``-3 month``, ``-7 day``) or through a key column of the
   calendar (``times.py_day``). Requires a calendar (:tag:`date`) and a
   single-equality join from the measure group to it. Empty when the query
   has no calendar level. See the Limits in
   :ref:`smart_measures`.

   Syntax: ``--offset=`-1 year``` or ``--offset=`<calendar alias>.<column>```

   Example:

   .. code-block:: sql

      sum(sales.qty) as sales_py_qty --translation=`Sales Quantity PY` --offset=`-1 year`

.. tag:: exclude

   On a measure: compute it without the dimensions of the listed sources
   (comma-separated names of ``--olap_source`` blocks with
   ``--olap_dimensions``) — the denominator of a share. See the Limits in
   :ref:`smart_measures`.

   Syntax: ``--exclude=`Models,Stores```

   Example:

   .. code-block:: sql

      sum(sales.qty) as sales_all_qty --translation=`Sales all models` --exclude=`Models` --hide

.. tag:: semi

   On a measure: the value at a date instead of the sum — the aggregate over
   the rows of the last (``last``) or first (``first``) day with data inside
   the period of the cell (the finest calendar level on the axes; the whole
   filtered range without one). Stock, prices, headcount, balances: months on
   rows show the stock at the end of each month, the year total the stock at
   December 31, not the sum. Requires a calendar (:tag:`date`) and a
   single-equality join from the measure group to it, like :tag:`offset`;
   combines with :tag:`offset` and with :tag:`exclude` of non-calendar
   sources. See the Limits in
   :ref:`smart_measures` and :ref:`semi_measures`.

   Syntax: ``--semi=`last``` or ``--semi=`first```

   Example:

   .. code-block:: sql

      sum(stock.qty) as stock_qty --translation=`Stock Quantity` --semi=`last`

.. tag:: key

   On a dimension attribute: the column of the same dimension table that
   holds the id of this attribute. In the two-stage SQL form a dimension
   whose fields in the PivotTable all carry the tag is grouped and filtered
   by these ids, and the names are added after aggregation — the query a
   StarRocks materialized view built as "fact joined with dimensions,
   grouped by ids" can serve. See :ref:`level_keys` for the rules and for
   the requirements on the ids.

   The value is ``<alias>.<column>`` — one column of the source the field
   belongs to. When the field is its own id (``calendar.month_id``) or the
   table has no separate id for it, name the column of the field itself.
   The tag is accepted on dimension attributes only; a wrong value is
   reported by the syntax check and ignored by the server. It has no effect
   in the legacy SQL form.

   Syntax: ``--key=`<alias>.<column>```

   Example:

   .. code-block:: sql

      products.category_name as products_category --hierarchy=`Products` --translation=`Category` --key=`products.category_id`

.. _unified_example:

Unified example
---------------

All tags listed in the table above are used together in a single cube definition example below.

This example demonstrates how SQL tags are embedded into a cube SQL script
and how they describe cube structure, measures, dimensions, security rules
and visibility settings.

The script represents a complete cube definition and can be used
as a reference when creating new OLAP cubes XLTable for ClickHouse.

.. code-block:: sql

    CREATE OR REPLACE TABLE db.olap_definition 
    ENGINE = MergeTree() ORDER BY id AS

    SELECT 'myOLAPcube' AS id,
    '	
    with calendar as (
        SELECT *, toString(toDate(day_str) - INTERVAL 1 YEAR) AS py_day_str
        FROM db.Times where year_str in (`2023`, `2024`, `2025`)
    )

    --olap_cube
    --olap_calculated_fields Calculated fields
    (sales_sum_sum / nullif(sales_sum_qty, 0)) as calc_avg_price --translation=`Average Price` --format=`#,##0.00;-#,##0.00`

    --olap_source Sales
    SELECT
    --olap_measures
     sum(sales.qty) as sales_sum_qty --translation=`Sales Quantity` --format=`#,##0;-#,##0` --description=`Units sold, pcs` --synonyms=`quantity;units;pieces`
    ,sum(sales.sum) as sales_sum_sum --translation=`Sales Amount` --format=`#,##0.00;-#,##0.00` --hide
    ,sum(sales.qty) as salesly_sum_qty --translation=`Sales last year Quantity` --format=`#,##0;-#,##0` --offset=`times.py_day_str`
    ,sum(sales.sum) as salesly_sum_sum --translation=`Sales last year Amount` --format=`#,##0.00;-#,##0.00` --hide --offset=`times.py_day_str`
    FROM db.Sales sales
    LEFT JOIN db.Stores stores on sales.store = stores.id
    LEFT JOIN db.Models models on sales.model = models.id
    LEFT JOIN calendar times on sales.date_sale = times.day_str
    LEFT JOIN db.Currencies curr on sales.currency = curr.id --relationship=`part-source`
    --olap_drillthrough
    stores_name, regions_name, models_name, times_day_str, sales_sum_qty, sales_sum_sum

    --olap_source Stock
    SELECT
    --olap_measures
     sum(stock.qty) as stock_sum_qty --translation=`Stock Quantity` --description=`Current stock on hand, pcs: a single snapshot, not tied to dates`
    FROM db.Stock stock
    LEFT JOIN db.Stores stores on stock.store = stores.id
    LEFT JOIN db.Models models on stock.model = models.id

    --olap_source Stores
    SELECT
    --olap_dimensions
     stores.id as store_id --translation=`Store ID`
    ,stores.name as stores_name --translation=`Store` --folder=`Distribution`
    FROM db.Stores stores
    LEFT JOIN db.Regions regions on stores.region = regions.id

    --olap_source Regions
    SELECT
    --olap_dimensions
     regions.name as regions_name --translation=`Region`
    FROM db.Regions regions
    LEFT JOIN db.Managers managers on regions.id = managers.region --relationship=`many-to-many`

    --olap_source Managers
    SELECT
    --olap_dimensions
     managers.name as managers_name --translation=`Manager`
    FROM db.Managers managers

    --olap_source Models
    SELECT
    --olap_dimensions
     models.name as models_name --translation=`Model`
    FROM db.Models models

    --olap_source Dates
    SELECT
    --olap_dimensions
     times.year_str as times_year_str --hierarchy=`Dates` --translation=`Year` --date=`year`
    ,toQuarter(toDate(times.day_str)) as times_quarter_str --hierarchy=`Dates` --translation=`Quarter` --date=`quarter`
    ,times.month_str as times_month_str --hierarchy=`Dates` --translation=`Month` --date=`month`
    ,times.day_str as times_day_str --hierarchy=`Dates` --translation=`Day` --date=`day`
    FROM calendar times

    --olap_user_role
    --olap_user_groups
    olap_users  
    --olap_calculated_fields_visible
    all
    --olap_measures_visible
    sales_sum_qty, stock_sum_qty
    --olap_dimensions_visible
    all
    --olap_access_filters
    regions_name in (`North`, `South`)

    --olap_description
    Sales fact cube, one row per sale line.

    Answers questions about quantity and stock by store, region, manager,
    model and date.
    --olap_ai_instructions
    Compare years only over completed months.
    ' AS definition

------------------------------------------------------------

Jinja context variables
-----------------------

The Jinja ``context`` object handed to cube templates — its ``cube`` / ``request``
/ ``sql`` namespaces plus ``user`` and ``now`` — is documented in the
:doc:`Jinja chapter <jinja>`. See :ref:`jinja_var`.

------------------------------------------------------------

settings.json schema
--------------------

Server configuration parameters — server behavior, authentication, caching,
system limits and the ``EXPORT`` section — are documented on the
:doc:`settings` page.
