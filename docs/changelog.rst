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

- **Many-to-many: facts with no row in the dimension table** — with a
  ``many-to-many`` level on rows or columns, fact rows whose key has no row
  in the dimension table are shown under the empty item, the same as for an
  ordinary field, and are counted in the subtotals and the grand total: the
  grand total is the same with and without the level in the PivotTable.
  Cubes in which every fact row has a row in the dimension table show the
  same numbers as before. A filter on a many-to-many level keeps the fact
  rows linked to the selected items. See
  :ref:`many-to-many totals <m2m_totals>`.

- **A dimension source ends with its FROM line** — in a dimension source
  without ``LEFT JOIN``, a comment at the end of the ``FROM`` line or on the
  lines after it does not affect the link to the measure groups: the
  dimension slices the measures, and access filters on its fields apply to
  them. Any other text after the ``FROM`` line, such as a ``WHERE``
  condition, stops the cube from loading with an error naming the source,
  and the syntax check reports the line — move the condition to a CTE when
  upgrading. See :ref:`dimension source <cube_dimension_from>`.

- **ClickHouse: slicers when the selection has no data** — when the items
  selected in the other slicers and in the PivotTable filters have no data
  at all, a slicer lists all its items and marks them as items with no
  data, the same as on the other warehouses. See :ref:`excel_slicers`.

- **Web pivot and MCP: the size cap counts the raw result** — the
  :confval:`MAX_CELLS` cap for the web pivot (``POST /api/pivot``) and the
  MCP ``pivot_cube`` tool is measured on the raw warehouse result — unique
  row combinations × column combinations × measures, before rows with empty
  measures and switched-off subtotals are dropped — the same way the Excel
  path measures it. A result at or above the cap is always refused with the
  "narrow a filter or remove a level" message (HTTP 413) and is never shown
  partially.

- **Excel: item names with square brackets** — an item whose name has
  square brackets, paired or not — ``Milk [1L]``, ``[East``, ``Beta] old`` —
  is selected in filters and slicers (one item or several), expanded,
  collapsed and drilled through like any other item, in rows, columns and
  the filter area.

- **Excel: any characters in the filter search box** — the search box of the
  filter dropdown finds items by text with an apostrophe, a double quote or
  a square bracket — ``O'Brien``, ``32"``, ``[1L]`` — the same as by any
  other text.

- **MDX from other clients: spaces and keyword case** — a request written
  by hand or sent by another client gives the same result with or without
  spaces between its parts — ``[dimension] . [Region] . &[North]``,
  ``DrilldownLevel (...)`` — and with keywords in upper or lower case
  (``select ... on columns ... from``). See
  :ref:`excel_unsupported_expressions`.

- **MDX from other clients: DrilldownLevel on a single item** — a request
  that applies ``DrilldownLevel`` to an item named by its key gets the
  message *This request is not supported yet*. Expanding a single item in an
  Excel PivotTable works as before. See
  :ref:`excel_unsupported_expressions`.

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

- **Ubuntu update keeps the data folder** — ``update_xltable.sh`` leaves the
  ``data/`` folder of the installation (``/usr/olap/xltable/data``) in place:
  a DuckDB database file and Parquet or CSV files stored there are kept
  across updates with their owner, together with ``settings.json``, the
  license, the cubes folder and the folders of saved web reports and
  dashboards (:confval:`REPORTS_FOLDER`, :confval:`DASHBOARDS_FOLDER`).
  Run the update with the
  ``update_xltable.sh`` from the new ``install_ubuntu.zip``. See
  :ref:`linux_upgrade`.

- **Search on any level of a hierarchy in the Excel filter dropdown** — in
  the filter dropdown of a hierarchy Excel offers a list of levels next to
  the search box. The search runs on the level chosen there — a city or a
  store inside ``Geography``, a quarter or a month inside ``Dates`` — and
  the members found are shown in the tree under their parents. The filter
  takes exactly the members found and ticked, in every branch of the tree.
  When all members are ticked one by one, the filter is the same as **All**.

- **StarRocks: filter search ignores letter case in any alphabet** — the
  search in the Excel filter dropdown finds names in Cyrillic and other
  non-Latin scripts whatever the case of the letters.

- **Rows without data are hidden in Excel** — a row or a column of the
  PivotTable in which every measure is empty (the warehouse returned
  ``NULL``) is not shown. To hide rows by a condition, return ``NULL`` from
  the measures — for example ``nullif(measure, 0)`` on each measure placed
  in the PivotTable. A row with at least one value stays. Applies to every
  cube, with no setting. See :ref:`cube_empty_cells`.

- **Two-stage SQL form: the empty member follows the filters** — with
  :confval:`FILTER_MODE` ``key_list``, fact rows whose key is missing from
  the dimension table (or is ``NULL``) belong to the empty member and are
  counted whenever a filter or an access role admits it — for example a
  role written as ``not in (…)``; a filtered dimension table where one key
  maps to several rows is served in the legacy form. Both SQL forms return
  the same numbers on such data. See :ref:`sql_form_two_stage`.

- **Many-to-many: subtotal of a collapsed item** — with a ``many-to-many``
  level placed under another field in the PivotTable, the row of a collapsed
  item counts every fact row once, the same as the grand total: the rows add
  up to the total whether the items are expanded or collapsed. See
  :ref:`many-to-many totals <m2m_totals>`.

- **Access filters name a field outside hierarchies** — a role filter on a
  column that is also a level of a hierarchy is written on a separate field
  with the same column; the filter then applies in every query whatever the
  user selects in the hierarchy. A filter that names a level of a hierarchy
  with two or more levels stops the cube from loading for that role with an
  error naming the field, and the syntax check reports it — move such a
  filter to a separate field when upgrading. See :ref:`cube_user_roles`.

- **Access filters: collapsing one item in Excel** — for a user whose role
  has an access filter, collapsing a single item in a PivotTable with
  several fields in rows or columns collapses that item only: the other
  items stay expanded, the same as for a user without a role. The access
  filter limits the data as before.

- **Item names with round brackets or with ON 0 / ON 1** — an item whose
  name has round brackets, paired or not — ``1) Food``, ``Shop (old``,
  ``Sale :)`` — or the words ``ON 0`` / ``ON 1`` — ``Line ON 1``,
  ``ADD-ON 1`` — is selected in filters, expanded, collapsed and drilled
  through like any other item, in rows, columns and the filter area.

- **Σ Values between fields in Excel** — with two or more measures, the
  **Σ Values** field can stand in any place among the fields in **Rows** or
  **Columns**: first, last or between two fields — for example ``Region``,
  **Σ Values**, ``Store``, where each region shows its measures and each
  measure its stores. See :ref:`excel_values_field`.

- **Field names are unique in a cube** — a cube in which two fields have the
  same name (the same ``--translation``, or an alias equal to another field's
  name) does not load, with an error naming it, and the syntax check reports
  the line; each field keeps its own numbers. Give such fields different
  names when upgrading. See :tag:`translation`.

- **Syntax check: access filter and unrelated measure groups** — the check
  warns when a role filter names a field that a measure group visible to the
  role is not joined to, so that the group is shown to the role in full. See
  :ref:`cube_user_roles`.

- **Cubes with the same name in several databases** — a client that works
  with two databases in one session and sends the same request to cubes with
  the same name gets the answer of the database it asked, for PivotTable
  data, slicers and drill-through.

- **Excel: a clear message for filters that are not supported yet** —
  **Label Filters**, **Value Filters**, **Top 10** and the PivotTable option
  **Include Filtered Items in Totals** are not supported yet. Excel shows a
  message that says so, and the PivotTable keeps its previous state. Filter
  by selecting items in the list, with the search box of the filter dropdown,
  or with slicers. See :ref:`excel_unsupported_filters`.

- **A clear message for requests that are not supported yet** — a request
  with an expression XLTable does not handle gets the message *This request
  is not supported yet* instead of data, and the server log names the
  expression. This covers an item whose name has square brackets when it is
  selected in a filter (one item or several), expanded or drilled through,
  ``CUBEVALUE`` with a field item and **Convert to Formulas**, cube formulas
  with sets or with a member name without a key, calculated members and
  named sets created in Excel, and MDX from other clients with functions
  such as ``TopCount`` or ``Except``. See
  :ref:`excel_unsupported_expressions`.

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

- **Empty cells for measures without data** — a measure that has no value
  for a cell (the warehouse returned ``NULL``: no rows in the measure group,
  a calculated field that returns ``NULL``, a previous-period measure
  without a previous period) is an empty cell in the PivotTable. A zero
  returned by the warehouse stays ``0``. To show ``0`` where there is no
  data, wrap the measure in ``coalesce(measure, 0)``. Applies to every cube,
  with no setting. See :ref:`cube_empty_cells`.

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

- **Single sign-on on Linux: finding the cause of a failed sign-in** — the
  installation guide lists the messages of the front's log with their
  causes and fixes (:ref:`linux_sso`, *When sign-in fails*), and describes
  the AES setting of the service account and ``/etc/krb5.conf`` for a
  server outside the domain DNS.

- **A cube definition may start with** ``--olap_cube`` — the cube-level block
  (calculated fields, the cube-level Jinja template) is read wherever it
  stands above the sources, including the very first line of the definition.
  A comment or a CTE before it is no longer needed.

- **Clearer name for the response cache limit** — the setting that caps the
  size of one cached PivotTable response is now
  :confval:`RESPONSE_CACHE_MAX_RESULT_MB`, in line with
  :confval:`SQL_CACHE_MAX_RESULT_MB` of the shared SQL result cache. The
  earlier name ``RESULT_CACHE_MAX_MB`` keeps working, so an existing
  ``settings.json`` needs no changes.

- **Response cache keeps responses up to 1 MB by default** — the default of
  :confval:`RESPONSE_CACHE_MAX_RESULT_MB` is ``1`` instead of ``16``: a
  PivotTable of several hundred rows is served from the response cache as
  before, and a larger one is built again from the shared SQL result cache.
  With many concurrent users the server answers large PivotTables faster:
  in a test with 100 users and 3 MB responses, 35 PivotTables per second
  instead of 18. A value set in
  ``settings.json`` stays in effect; to keep the earlier behaviour, set
  ``"RESPONSE_CACHE_MAX_RESULT_MB": 16``.

- **A cap on the cached responses** — the already-built responses of all
  sessions take no more than :confval:`RESPONSE_CACHE_MAX_MB` (256 MB by
  default), with both the SQLite and the Redis cache. When the cap is
  reached, a new response is not stored and is rebuilt from the shared
  SQL result cache; nothing is evicted. A response is removed once it
  expires (:confval:`METADATA_CACHE_TTL`, at most 10–20 minutes) — by
  Redis itself, or by the server in the background with the SQLite
  cache — so the space taken by the responses stays within the cap
  under any load.

- **Cache clearing after a data update covers the already-built
  responses** — ``POST /api/cache/clear`` with the default scope ``sql``
  clears the shared SQL result cache together with the responses built
  from it, so a report view opened before the data update shows the new
  data on the next request. User sessions and cube definitions stay
  untouched.

- **The SQLite cache stays compact on disk** — with the default SQLite
  cache, the server keeps the journal file next to the cache
  (``cache.db-wal``) small: once a minute it moves the journal into the
  cache file in the background and trims it. After a period of heavy load
  the journal takes at most 64 MB, and a restart of the server is quick.

- **Clearing a large cache does not hold up the other server processes** —
  with the default SQLite cache, a clearing (after a change of
  ``settings.json``, from the admin panel or by ``/api/cache/clear``)
  removes the entries in small portions: the other worker processes keep
  answering queries meanwhile, a process started during the clearing waits
  for its turn and starts, and a clearing interrupted by a restart continues
  from where it stopped.

- **Fixed: PivotTable without measures on a cube built on one table** — in a
  cube whose measures and dimensions read one table under one alias
  (``relationship=`one-table```, including cubes created by the cube
  generator), a PivotTable with fields from two or more dimension sources and
  no measure yet now shows the lists of values. PivotTables with a measure,
  with a single field, and cubes whose dimensions read their own tables are
  answered as before.

- **Fixed: overload protection could reject queries on an idle server** —
  with a ``MAX_CPU_PERCENT`` threshold set, :confval:`OVERLOAD_GUARD` could
  occasionally report "CPU usage 100%" and reject data queries for a few
  seconds while the processor was in fact free. The CPU load is now measured
  over a window of at least one second, so the threshold fires only under
  real load. The memory and disk thresholds were not affected.

- **Fixed: AI applications stay connected after a settings change with
  Redis** — with :confval:`CACHE_BACKEND` ``redis``, a change of
  ``settings.json`` signs users out and keeps the OAuth registrations and
  tokens of connected AI applications, the same as with the default SQLite
  cache.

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

- **Fixed: export to file and cube roles** — an export to file made within
  ten minutes after another user's export of the same cube could be built
  with that user's cube role (visible fields and access filters). The export
  now reads the cube definition for the exporting user every time. Pivot
  queries, drillthrough, MCP and the REST API were not affected. If you use
  cube roles together with export to file, update to this version.

- **Fewer connections to the warehouse** — the server now opens a warehouse
  connection only when a request actually reads from the warehouse; the
  service requests of Excel (metadata, pivots answered from the cache,
  session start) do not need one. This lowers the load on ClickHouse,
  Greenplum, StarRocks and DuckDB; Snowflake, BigQuery and Databricks already
  reused their connections. If the warehouse is unreachable, the error is now
  reported by the first request that reads metadata or data rather than by
  every request.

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

- **Large responses in the debug log** — with :confval:`WRITE_LOG` turned
  on, every response to Excel larger than 1 MB adds a ``Large response:``
  line to the server log: size, processing time, the time spent waiting for
  the warehouse, rows and cells of the pivot table, the cube and the user.
  The lines show how often heavy reports are requested; the threshold is
  :confval:`LOG_LARGE_RESPONSE_MB`.

- **Fixed: simultaneous first start of several worker processes** — on a
  fresh installation some worker processes could stop while creating the
  export store; the initialization now retries.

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

- **End User License Agreement** — every distribution now carries
  ``EULA.txt`` in its root; the text is also published on the
  :doc:`license` page. The Windows installer shows the agreement on its
  first page and requires acceptance; the Linux installer prints it and
  asks for acceptance on a fresh install (``--accept-eula`` for unattended
  installs, re-runs and updates do not ask again); the portable zip and the
  Windows Server package carry the file next to the executable.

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

- **Fixed: Greenplum — error on the first connection from Excel** — with a
  Greenplum / PostgreSQL warehouse the first connection attempt could fail
  with "Cannot read the list of cubes in database 'pg_catalog'" and succeed
  on the second one (since 2.1.3). System schemas
  (``pg_catalog``, ``information_schema``, ``pg_toast`` and the like,
  ``gp_toolkit``) are no longer listed as databases, and a schema without a
  cube table is again reported as a database with no cubes.

------------------------------------------------------------

XLTable 2.1.4 and older: :doc:`changelog_archive`.
