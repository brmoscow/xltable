.. _sql_generation_logic:

SQL generation logic
====================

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
---------------------------------------------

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
-----------------------------------------------------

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
