Calculations
============

Measures computed from other measures of a cube. The structure of the
definition they belong to is described in :doc:`cubes`.

- :ref:`calculated_fields` — an SQL expression over the measures of the
  cube;
- :ref:`smart_measures` — previous period, share and value at a date,
  written as a tag of the measure.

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
