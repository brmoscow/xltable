Version History
===============

Stay up to date with the latest releases by following us on
`Telegram <https://t.me/xltable_news>`_ or `X <https://x.com/XLTable>`_.

------------------------------------------------------------

Version 2.1.9 — 2026-12-25
--------------------------

- **StarRocks: materialized views with ids instead of names** — the new
  :tag:`key` tag on a dimension attribute names the column that holds its
  id. In the two-stage SQL form a dimension whose fields in the PivotTable
  all carry the tag is grouped and filtered by these ids, and the names are
  added after aggregation. A materialized view built as "fact joined with
  dimensions" then needs only the ids — it is smaller and faster to build —
  and StarRocks picks it for the query by itself; with foreign keys declared
  on the fact table the view serves PivotTables that touch any part of its
  dimensions. No setting to switch on: the tag works per dimension and per
  query, with either :confval:`FILTER_MODE`. Cubes without the tag generate
  the same SQL as before. The tag is meant for StarRocks; do not set it on
  ClickHouse. See :ref:`level_keys`.

- **Excel: Label Filters, Value Filters and Top 10** — the three filters of
  the field filter menu work in a PivotTable. **Label Filters**: every item
  of the dialog — equals, begins with, ends with, contains, greater than,
  between and their negations. **Value Filters**: equals, greater than, less
  than, between and their negations on any measure of the cube, including a
  measure that is not in the Values area. **Top 10**: the first or the last
  items by count, percent or sum. The filters work on a field in rows or in
  columns and on a level of a hierarchy, together with selected items, the
  filter area and slicers; subtotals and the grand total are computed over
  the items that remain. See :ref:`excel_pivot_filters`.

- **Excel: Value Filters and Top 10 on a nested field** — on the second or a
  deeper field of rows or columns the filter works on combinations of items:
  with ``Region`` and ``Model`` in rows, *greater than 4,800* on ``Model``
  tests every pair of a region and a model, and *Top 2* keeps the two best
  models of every region. Several filters apply in the order they were
  created. See :ref:`excel_pivot_filters`.

- **Three or more fields: expanding and collapsing on several levels** —
  with three or more separate fields in rows or columns — ``Region``,
  ``Store``, ``Model`` — items are expanded and collapsed on several levels
  at once in any combination: one region collapsed while every store is
  expanded, a single region expanded together with all its stores, one store
  collapsed inside the only expanded region. A nested field is shown only
  under items that are shown themselves, and the row of a collapsed item
  shows its total. See :ref:`excel_expand_collapse`.

.. rubric:: Upgrade notes

- **Access filters on a dimension with text after its FROM line** — in
  earlier versions a comment or a condition after the ``FROM`` line of a
  dimension source without ``LEFT JOIN`` cut the link between the dimension
  and the measures, so an access filter on its fields did not limit them. Comments are now ignored,
  and any other text, such as a ``WHERE`` condition, stops the cube from
  loading with an error naming the source: move the condition to a CTE. If
  you use access filters, update to this version. See
  :ref:`dimension source <cube_dimension_from>`.

- **Many-to-many totals include facts with no row in the dimension table** —
  such facts are shown under the empty item and counted in the subtotals and
  the grand total, so the totals of these PivotTables can grow. Cubes in
  which every fact row has a row in the dimension table show the same numbers
  as before. See :ref:`many-to-many totals <m2m_totals>`.

- **Totals of collapsed items with three or more fields** — in earlier
  versions, with three or more separate fields in rows or columns expanded on
  several levels, the total of a collapsed item could be too high. Refresh
  such PivotTables after the update. See :ref:`excel_expand_collapse`.

.. rubric:: Fixes and improvements

- Excel: item names and the filter search box accept any characters,
  including square brackets, quotes and apostrophes.
- ClickHouse: a slicer lists all its items when the current selection has no
  data, as on the other warehouses.
- Web pivot and MCP: :confval:`MAX_CELLS` is measured the same way as in
  Excel, on the raw warehouse result.
- MDX from other clients: spaces and keyword case do not matter.

------------------------------------------------------------

Version 2.1.8 — 2026-12-14
--------------------------

- **Dashboards built by AI** — an AI assistant connected through MCP builds
  a dashboard on your cubes and publishes it on the XLTable server: declared
  datasets plus a page with any layout and charts. You get a link; the
  dashboard is live, stays inside your network, and every viewer sees the
  data their own access rights allow. Dashboards appear in the **Reports**
  list next to the pivot reports; **Sources** shows the cube queries behind
  each one. Four new MCP tools: ``get_dashboard_guide``,
  ``check_dashboard``, ``save_dashboard``, ``get_dashboard``; the documents
  are stored in :confval:`DASHBOARDS_FOLDER` and available through
  ``/api/dashboards``. See :ref:`dashboards`.

- **Search on any level of a hierarchy in the Excel filter dropdown** — in
  the filter dropdown of a hierarchy Excel offers a list of levels next to
  the search box. The search runs on the level chosen there — a city or a
  store inside ``Geography``, a quarter or a month inside ``Dates`` — and
  the members found are shown in the tree under their parents. The filter
  takes exactly the members found and ticked, in every branch of the tree.
  When all members are ticked one by one, the filter is the same as **All**.

- **Σ Values between fields in Excel** — with two or more measures, the
  **Σ Values** field can stand in any place among the fields in **Rows** or
  **Columns**: first, last or between two fields — for example ``Region``,
  **Σ Values**, ``Store``, where each region shows its measures and each
  measure its stores. See :ref:`excel_values_field`.

- **Ubuntu update keeps the data folder** — ``update_xltable.sh`` leaves the
  ``data/`` folder of the installation (``/usr/olap/xltable/data``) in place:
  a DuckDB database file and Parquet or CSV files stored there are kept
  across updates with their owner, together with ``settings.json``, the
  license, the cubes folder and the folders of saved web reports and
  dashboards (:confval:`REPORTS_FOLDER`, :confval:`DASHBOARDS_FOLDER`).
  Run the update with the
  ``update_xltable.sh`` from the new ``install_ubuntu.zip``. See
  :ref:`linux_upgrade`.

.. rubric:: Upgrade notes

- **Access filters name a field outside hierarchies** — a role filter on a
  level of a hierarchy with two or more levels stops the cube from loading
  for that role, with an error naming the field. Add the same column as a
  separate field and write the filter on it. In earlier versions such a
  filter could show rows outside the role. If you use one, update to this
  version. See :ref:`cube_user_roles`.

- **Field names are unique in a cube** — a cube in which two fields have the
  same name (the same ``--translation``, or an alias equal to another field's
  name) does not load, with an error naming it. In earlier versions one of
  two measures with the same name could show the numbers of the other. Give
  such fields different names. See :tag:`translation`.

- **Value Filters and Top 10 in PivotTables with one measure** — in earlier
  versions, starting with 2.1.3, these filters could double the values. In
  this version they get a message that they are not supported yet; they work
  from 2.1.9. See :ref:`excel_pivot_filters`.

- **Rows without data are hidden in Excel** — a row or a column of the
  PivotTable in which every measure is empty (the warehouse returned
  ``NULL``) is not shown. See :ref:`cube_empty_cells`.

- **Many-to-many: subtotal of a collapsed item** — the row of a collapsed
  item counts every fact row once, so the rows add up to the grand total
  whether the items are expanded or collapsed. See
  :ref:`many-to-many totals <m2m_totals>`.

- **Two-stage SQL form: facts with no row in the dimension table** — with
  :confval:`FILTER_MODE` ``key_list`` they are counted under the empty item
  whenever a filter or an access role admits it, the same as in the legacy
  form. See :ref:`sql_form_two_stage`.

.. rubric:: Fixes and improvements

- A request that is not supported yet gets a clear message instead of data.
  See :ref:`excel_unsupported_expressions`.
- Cubes with the same name in several databases: a session that works with
  two databases gets the answer of the database it asked.
- Excel: for a user with an access filter, collapsing one item leaves the
  other items expanded.
- Excel: item names with round brackets or the words ``ON 0`` / ``ON 1`` work
  in filters, expanding and drillthrough.
- StarRocks: the filter search ignores letter case in any alphabet.
- The syntax check warns when an access filter does not reach a measure group
  visible to the role. See :ref:`cube_user_roles`.

------------------------------------------------------------

Version 2.1.7 — 2026-12-11
--------------------------

- **Field names in the user's language** — a cube can carry the names of its
  measures, calculated fields, dimensions, hierarchy levels, hierarchies and
  field-list folders in several languages. The translations live in their
  own block at the end of the definition, one block per language:
  ``--olap_translations en`` followed by lines like
  ``Сату сомасы = Sales Amount``. Excel shows each user the captions of
  their Office display language, with no server setting; a name missing from
  the block is shown as it is. A workbook built in one language opens and
  refreshes in another, and the field list, PivotTable headers and
  drillthrough column headers switch to the reader's language on
  **Refresh**. See :ref:`cube_field_languages`.

- **Slicer Settings: items with no data** — the check boxes **Hide items
  with no data**, **Visually indicate items with no data** and **Show items
  with no data last** in **Slicer Settings** work as with Analysis Services,
  for a slicer on a plain field and on hierarchy levels, and are saved with
  the workbook. With **Visually indicate items with no data** cleared, the
  slicer lists all members of the field in cube order, read from the
  dimension table, and a filter change in the PivotTable does not query the
  fact table for the slicer. Use it on a large warehouse to keep filtering
  fast. See :ref:`excel_slicers`.

- **Fast sign-in in large Active Directory domains** — the groups of a
  user, nested groups included, are read in a few short requests to the
  domain controller, and the time depends on the number of the user's own
  groups, not on the size of the domain. In a test domain with 30,000
  groups and 20,000 users the lookup for a user with 200 groups takes
  0.07 s instead of 6.6 s. For groups of the ``domain_full`` domain,
  ``access_groups``, ``ADMIN_GROUPS`` and group rights in cubes need no
  changes. A user with more than 1,000 groups
  gets the complete list. The connection to the controller has
  time limits (5 s to connect, 30 s for a reply), and a group lookup
  longer than 3 seconds is written to the server log as a warning. A
  sign-in by domain password over HTTP Basic made while the controller
  cannot be reached is not counted as a failed password attempt. See
  :confval:`CREDENTIAL_ACTIVE_DIRECTORY`.

- **Ubuntu installer checks its input before it changes the server** —
  ``settings.json``, the certificate with its key and, in the ``--auth ad``
  mode, the Kerberos realm are checked before the first step: on an error
  the installer stops with a one-line message that names the file and what
  to fix, and the server is left as it was. A certificate that is not
  issued for the server name and a keytab for another name or realm are
  reported as warnings — at the start and again in the final summary, next
  to the Kerberos realm in effect. If Apache does not start, the installer
  prints the lines of its logs that name the cause and what listens on
  ports 80 and 443. See :ref:`install_checks`.

.. rubric:: Upgrade notes

- **Empty cells for measures without data** — a measure that has no value
  for a cell (the warehouse returned ``NULL``) is an empty cell in the
  PivotTable; a zero returned by the warehouse stays ``0``. To show ``0``
  where there is no data, wrap the measure in ``coalesce(measure, 0)``. See
  :ref:`cube_empty_cells`.

- **Response cache limits** — one cached PivotTable response takes up to 1 MB
  by default instead of 16 MB, and all of them together up to 256 MB
  (:confval:`RESPONSE_CACHE_MAX_MB`). In a test with 100 users and 3 MB
  responses the server answered 35 PivotTables per second instead of 18. To
  keep the earlier behaviour, set ``"RESPONSE_CACHE_MAX_RESULT_MB": 16``. The
  setting :confval:`RESPONSE_CACHE_MAX_RESULT_MB` was called
  ``RESULT_CACHE_MAX_MB`` before; the earlier name keeps working.

.. rubric:: Fixes and improvements

- ``POST /api/cache/clear`` also clears the responses built from the SQL
  result cache, so a report shows the new data on the next request.
- The SQLite cache stays compact on disk, and clearing a large cache does not
  hold up the other server processes.
- A cube definition may start with ``--olap_cube``: a comment or a CTE before
  it is no longer needed.
- The guide to single sign-on on Linux lists the messages of a failed sign-in
  with their causes and fixes. See :ref:`linux_sso`.
- A PivotTable without measures shows the lists of values on a cube built on
  one table.
- :confval:`OVERLOAD_GUARD`: the CPU threshold fires only under real load.
- With the Redis cache, AI applications stay connected after a change of
  ``settings.json``.

------------------------------------------------------------

Version 2.1.6 — 2026-11-19
--------------------------

- **Row-level security from a warehouse table** — a value of a role's
  :tag:`olap_access_filters` line can be the connected user:
  ``acl_login in ({{ context.user.sql }})``. Describe the "login → store"
  (or "login → product group") mapping table in the cube as a dimension with
  a login field, join it to a dimension or to the measure sources, and filter
  the login by the user — as dimension security tied to ``UserName()`` in
  Analysis Services. The rights live in the warehouse and change without
  editing the cube; the filter is an ordinary access filter, so it covers
  pivot queries in both SQL forms, filter dropdowns, drillthrough, MCP, the
  REST API and the SQL endpoint, and the source copies made by :tag:`offset`
  and :tag:`exclude` (for a measure that excludes the very dimension the
  rights are given by, join the mapping table to the measure source — the
  two ways of joining are compared in the documentation). The
  ``--olap_jinja`` scripts that joined the fact to a user-mapping table are
  no longer needed. See :ref:`access_filters_user`.

- **Large pivot tables: about twice as fast, with less waiting for other
  users** — on our test server a pivot table of one million cells is built
  in 1.0 s instead of 2.1 s (many columns) and in 3.3 s instead of 7.5 s
  (many rows). Most of this work no longer blocks the worker process, so the
  requests of other users are served alongside it. With 400 simultaneous
  clients the server answers about 20% more requests on ordinary reports and
  about 1.5 times more when every client also opens a heavy report, and its
  processes take less than half the memory. The response Excel receives is
  byte for byte the same. Nothing has to be configured: the native module
  that does this work is part of every distribution — Ubuntu, XLTable
  Desktop and Windows Server. See :ref:`native_module`.

- **Installations for hundreds of simultaneous users (Ubuntu)** — the
  installer now sizes the server for the machine. It starts one worker
  process per CPU core (no more than the memory in gigabytes and no more
  than 16 by default; up to 64 with ``XLTABLE_INSTANCES``, the former
  maximum was 10 and the default 4) — on our test server going from 4 to 8
  processes doubled the throughput. The Apache front serves up to 800
  requests at the same time instead of the 150 of a stock Apache
  (``XLTABLE_FRONT_WORKERS`` raises it further) and gives each request to
  the least busy process. A server process accepts up to 500 connections
  instead of 100 (:confval:`SERVER_CONNECTION_LIMIT`). An existing
  installation keeps its process count; re-run
  ``install_xltable.sh`` to get the new front settings. See
  :ref:`install_ubuntu`.

- **Faster under many users: sign-in with the Redis cache and the license
  seat check** — with :confval:`CACHE_BACKEND` ``redis`` a sign-in now reads
  only the sessions of the user who signs in, so its time does not depend on
  the number of users. The check of a named license seat is a single read
  for a user who already has a seat, which raised the throughput of a server
  with the default SQLite cache by about 20% in our test. The "last seen"
  time on the license page is now updated at most once an hour.

.. rubric:: Upgrade notes

- **Export to file and cube roles** — an export to file made within ten
  minutes after another user's export of the same cube could be built with
  that user's cube role (visible fields and access filters). The export now
  reads the cube definition for the exporting user every time. Pivot queries,
  drillthrough, MCP and the REST API were not affected. If you use cube roles
  together with export to file, update to this version.

.. rubric:: Fixes and improvements

- The server opens a warehouse connection only when a request reads from the
  warehouse, which lowers the load on ClickHouse, Greenplum, StarRocks and
  DuckDB.
- With :confval:`WRITE_LOG` on, the server log names the heavy reports: a
  line for every response larger than :confval:`LOG_LARGE_RESPONSE_MB`.
- Several worker processes start reliably on a fresh installation.

------------------------------------------------------------

Version 2.1.5 — 2026-11-11
--------------------------

- **Built-in demo data in XLTable Desktop** — a fresh installation is
  connected to a demo warehouse out of the box: a local DuckDB file with a
  synthetic retail chain (40 stores, 10 years of sales, returns, plan and
  store traffic) and two ready cubes, *Demo Sales* and *Demo Store
  Operations*. Excel and AI assistants work right after the install, no
  warehouse credentials needed; your own warehouse is saved on the
  **Warehouse connection** page as before, and the demo cubes stay as
  examples of the cube format. See :ref:`demo_data`.

- **SQL endpoint: cubes as PostgreSQL tables for BI tools** — a separate
  service of the server edition (``main.bin sql-endpoint`` on Ubuntu,
  ``python xlmain.py sql-endpoint`` on Windows Server, port 5433) speaks
  the PostgreSQL wire protocol, so DataLens, DBeaver, psql and other
  clients with a PostgreSQL driver see every cube as
  a flat table: hierarchy levels and measures as columns. A plain
  ``SELECT … WHERE … GROUP BY`` becomes a pivot query of the same engine —
  the same users, cube roles, row-level security, result cache and logs as
  in Excel, MCP and the REST API; raw SQL never reaches the warehouse. The
  endpoint is a license feature (``"sql": true``) and is configured with the
  :confval:`SQL_ENDPOINT` section. Power BI is not a target of the SQL
  endpoint — it connects through XMLA. See :doc:`sql_endpoint`.

- **Cube authoring tools for AI assistants** — two MCP tools for cube authors
  (:confval:`ANALYST_GROUPS` / :confval:`ADMIN_GROUPS`): ``check_cube``
  validates a cube definition text with the Excel parser without saving it
  (findings with line numbers), and ``run_sql`` — off by default, enabled
  with ``MCP.run_sql`` — runs one read-only SQL statement against the
  warehouse to explore tables and collect control figures while building a
  cube (row cap, timeout, schema allow-list, every call logged). The
  assistant writes the definition, XLTable checks it, a person saves it; the
  connection instructions link the assistant to the cube format and the
  cube definition skill. With ``run_sql`` enabled, ``list_warehouse_tables``
  is also available with the ``olap_definition`` cube source. See
  :ref:`mcp_authoring`.

- **End User License Agreement** — every distribution now carries
  ``EULA.txt`` in its root; the text is also published on the
  :doc:`license` page. The Windows installer shows the agreement on its
  first page and requires acceptance; the Linux installer prints it and
  asks for acceptance on a fresh install (``--accept-eula`` for unattended
  installs, re-runs and updates do not ask again); the portable zip and the
  Windows Server package carry the file next to the executable.

.. rubric:: Fixes and improvements

- Greenplum / PostgreSQL: the first connection from Excel works right away,
  and system schemas are not listed as databases.

------------------------------------------------------------

XLTable 2.1.4 and older: :doc:`changelog_archive`.
