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

Version 2.1.4 — 2026-10-18
--------------------------

- **Export to Apache Ossie** — a cube definition can be downloaded as an
  `Apache Ossie <https://github.com/apache/ossie>`_ semantic model (YAML or
  JSON, format ``0.2.0.dev0``): sources become datasets, levels fields,
  measures metrics in the portable ``OSSIE_SQL_2026`` dialect where the
  expression allows it, joins relationships; descriptions, synonyms and AI
  instructions travel along. What Ossie has no place for — hierarchies,
  folders, formats, smart-measure tags, Jinja, CTEs — is kept in a
  ``XLTABLE`` vendor extension, so nothing is lost. **Export → Apache Ossie
  (YAML)** on the Definition tab of the Cubes page, or ``GET
  /api/cubes/<cube>/ossie``; roles and access filters only with
  ``?roles=1``. See :doc:`ossie`.

- **Smart measures** — three tags in the cube definition replace the second
  measure group and the Jinja date shift for the most common calculations:
  :tag:`date` marks the calendar levels, :tag:`offset` gives the same measure
  for the previous period (``--offset=`-1 year``` or a key column of the
  calendar for fiscal and 52/53-week calendars), :tag:`exclude` computes a
  measure without the dimensions of a source — the denominator of a share.
  Every derived measure is still an explicit line with its own name and
  format; the server expands the tag into the cube you would write by hand,
  so filters, roles, drillthrough and the cache work unchanged. The syntax
  checker validates the tags. See :ref:`smart_measures`.

- The sample cubes of every dialect, the ClickHouse reference cube and the
  cube-definition skill define *Sales last year* with ``--offset`` on a key
  column of the calendar (``py_day_str`` in the ``calendar`` CTE) instead
  of a second measure group with a Jinja date shift; the date levels carry
  :tag:`date`.

- **Many-to-many totals** — with a ``many-to-many`` level on rows or columns
  the grand total ``[All]`` and the subtotals of other dimensions summed the
  copies of the fact rows the join produces (two managers per region doubled
  the region subtotal). The engine now numbers the copies and counts every
  fact row once in the grouping sets without that level; the rows of the
  level itself and queries with the level only in a filter are unchanged.
  The Jinja workaround (``row_number()`` over the ``SELECT DISTINCT``
  subquery, a ``_ded`` twin of the measure) is no longer needed — the syntax
  checker points it out (``CHK_M2M_JINJA_HINT``). See
  :ref:`many-to-many totals <m2m_totals>`.

- **Semi-additive measures** — ``--semi=`last``` (or ``first``) on a measure
  shows its aggregate over the last (first) day with data inside the period
  of the cell instead of the sum over all days: stock, prices, headcount,
  balances. Months on rows give the stock at the end of each month, the year
  total the stock at December 31 — not the sum of twelve months; a year in
  the filter with stores on rows gives every store at that date. Works in the
  engine without a copy of the measure group (window twins of the measure
  per calendar level), combines with ``--offset`` (the stock at the end of
  the same month a year ago). Replaces the hand-written "max date" subquery
  or the separate snapshot source. The syntax checker validates the tag
  (``CHK_SEMI_VALUE``, ``CHK_SEMI_CALENDAR``) and warns about a calendar
  hierarchy level without ``--date`` (``CHK_DATE_HIERARCHY_UNTAGGED``). See
  :ref:`value at a date <semi_measures>`.

Version 2.1.3 — 2026-10-08
--------------------------

- **Cubes page** — ``/cubes`` in the web application: the state of every
  cube without opening Excel. The list shows a status per cube; the card
  shows the checker findings with line numbers (**Problems**), the cube as
  the server understood it — sources, dimensions and levels with their
  SQL, measures with formats, calculated fields, roles (**Structure**), a
  pivot table on the cube with the exact SQL sent to the warehouse, the
  query time and the cache flag (**Preview**), and the read-only text with
  the problem lines highlighted (**Definition**). The analyst edits the
  cube in their own editor as before and presses **Refresh**. The page is
  open to the new :confval:`ANALYST_GROUPS` and to administrators; by
  default a user sees the cubes their roles allow, an administrator may
  show all. The admin console opens Reports and Cubes from its header, in
  a new tab. See :doc:`web_cubes` and the endpoints in :doc:`api`.

- Free desktop edition: the **Cubes** list page of the admin console is
  gone — the cubes with their status live on the Cubes page of the web
  application; **Create cube** (the wizard) stays in the admin console as a
  standalone menu item next to Quick start.

- The **MCP access** page of the admin console is now **Sign-ins**: it
  lists and revokes the OAuth tokens of AI applications and of the web
  application (Reports, Cubes) alike.

- **Web pivot table (preview)** — ``/reports``: an Excel-like pivot table in
  the browser — the third way to work with the cubes, next to Excel and AI
  assistants; nothing to install, so it also serves macOS and anyone without
  Excel. The field list, the four
  areas with drag and drop, compact layout, subtotals, hierarchies with
  ⊞/⊟, report filters with a member tree, "Σ Values" on rows or columns,
  "Defer Layout Update" and "Update" follow Excel so that Excel users need
  no training. The same engine, roles, row-level security and SQL cache as
  Excel: the SQL of a layout is byte-for-byte the SQL Excel sends for it.
  Sign-in through the server's OAuth page (or HTTP Basic where OAuth is not
  available); a license feature flag of its own (``web``), seats shared with
  Excel. Reports are saved as JSON documents in :confval:`REPORTS_FOLDER`
  and opened by link: the start page lists the user's own reports (an
  administrator sees everyone's), any signed-in user may open a report by
  its link, the owner or an administrator edits and deletes, anyone else may
  save a copy; the documents are also available through
  ``/api/reports`` for scripts and AI agents (see :doc:`api`).

- The same measure dragged into **Values** a second time — the usual way to
  show a number next to its **Show Values As** percentage — no longer fails
  the pivot: the server returns the measure twice, as Analysis Services
  does, and Excel fills both columns. See :ref:`excel_show_values_as`.

- **Filter type ``paths``** in ``POST /api/query`` and the ``query_cube`` MCP
  tool — member paths down a hierarchy (an OR of paths), the form the web
  pivot's report filter sends. See :doc:`api`.

- **Removed: the legacy ``OWNERS`` setting** — admin accounts bypassing
  user groups (a remnant of version 1.x) are no longer read: administrators
  are defined only by :confval:`ADMIN_GROUPS` (local accounts via
  :confval:`USERS` / :confval:`USER_GROUPS`, domain accounts via their
  Active Directory groups). A configuration that still contains ``OWNERS``
  starts normally and logs a warning; the listed accounts no longer have
  admin access. See :confval:`ADMIN_GROUPS`.

- **REST API for cubes** — ``GET /api/cubes``, ``GET /api/cubes/<cube>``
  and ``POST /api/query`` return the cube list, a cube schema and an
  aggregated pivot query as JSON, through the same engine, roles,
  row-level security and cache as Excel and MCP: for ETL, scripts, portals
  and BI tools without XMLA or an MCP client. Authorization is per user —
  an OAuth 2.1 token (the same one MCP clients get), HTTP Basic or the
  identity from an authenticating front; the API is a license feature flag
  (``api``) of its own. The query response carries ``columns`` with the
  type of each column — the ``query_cube`` MCP tool returns them as well.
  See :doc:`api`.

- **Per-user access on agent platforms: ``X-Effective-User``** — a service
  account listed in :confval:`IMPERSONATION_USERS` may name the actual user
  in the ``X-Effective-User`` header of ``/mcp`` and REST API requests (the
  ``EffectiveUserName`` pattern of Analysis Services). XLTable applies that
  user's cube roles, access filters and pivot context, and the user — not
  the service account — takes the named seat. Built for LibreChat, Numira
  and other platforms with one MCP configuration per workspace. See
  :ref:`mcp_effective_user`.

- **Database visibility per user group** — in the server edition with
  ``CUBE_SOURCE=database`` two new settings limit which warehouse databases
  (cube catalogs) a user sees: :confval:`DATABASES` for the server as a
  whole and :confval:`GROUP_DATABASES` per user group (local groups from
  ``USER_GROUPS`` or Active Directory groups). The filter applies to the
  catalog list in Excel, ``list_databases`` in MCP and the REST API, and a
  hidden database named directly is rejected, not only left out. Without
  the settings every database with an ``olap_definition`` table is visible,
  as before. The **Cache** page of the admin console shows the resulting
  list per user. See :confval:`GROUP_DATABASES`.

- **CSV export available from header cells too** — the **Additional
  Actions** → **Export full table to CSV** menu item now appears when
  right-clicking a row or column header of the pivot, not only a value
  cell. See :ref:`excel_export`.

- **SQL form per cube** — the :tag:`sql_form` and :tag:`filter_mode` tags in
  a cube definition override the server-wide :confval:`SQL_FORM` and
  :confval:`FILTER_MODE` settings for that cube, so cubes tuned for different
  pre-aggregate strategies (key lists vs. joined names, or no pre-aggregates
  at all) can share one server. An unknown tag value is reported by the
  syntax check and the server setting applies. See :ref:`sql_form_two_stage`.

- **String literals in cubes: backticks everywhere** — the parser has always
  read a backtick as a single quote, and this is now the documented,
  recommended way to write string literals anywhere in a cube definition
  (SQL expressions, CTEs, Jinja blocks, access-filter values): a definition
  without single quotes is pasted into the ``olap_definition`` table as-is,
  with no quote doubling. Autogen now emits date templates with backticks,
  the syntax check warns about single quotes in cube SQL, and the sample
  scripts use backticks throughout. See :ref:`cube_backtick_literals`.

- **Autogen: quantity columns become SUM measures** — integer columns named
  like quantities or amounts (``qty``, ``cnt``, ``amount``, ``total``,
  ``weight`` …, matched as parts of the name: ``qty_ordered``) are now
  classified as SUM measures even when they hold only a few small values;
  previously such a column became a category dimension and the PivotTable
  could not sum it. Small integers without a name signal (``grade``,
  ``status_code``) remain categories. See :ref:`cube_autogen`.

- **DMV queries answered** — ``SELECT ... FROM $system.<rowset>`` statements
  sent by ADOMD/ADODB clients, Power BI and third-party OLAP browsers (Excel
  never sends them) are now recognized: ``DBSCHEMA_CATALOGS``,
  ``MDSCHEMA_CUBES``, ``MDSCHEMA_DIMENSIONS`` and ``MDSCHEMA_MEASURES`` return
  a tabular result built from the same data as the corresponding Discover
  responses, other rowsets get a clear "not supported" message instead of an
  internal error.

- **Ubuntu installer: dedicated service user** — ``bash install_xltable.sh
  --service-user olap`` runs the workers as a system user without a login
  shell instead of the account that ran the installer; the user is created
  when missing and owns the application folder, and later re-runs of the
  installer and ``update_xltable.sh`` keep it. Both scripts now perform file
  operations through ``sudo``, so an installation owned by the service user
  can be updated by any administrator. See :ref:`install_ubuntu`.

- **Windows installation: pinned dependency versions** — the server
  distribution now ships ``requirements.lock`` with the exact library
  versions the release was built and tested with; the manual Windows
  (IIS) install and update steps use it instead of ``requirements.txt``.
  See :ref:`install_windows`.

- **Managed ClickHouse and corporate CAs are trusted** — the first query to
  a cloud ClickHouse (Yandex Cloud and others) from the distribution failed
  with ``CERTIFICATE_VERIFY_FAILED``: the provider's CA is not among the
  public roots. The new ``ca_cert`` key of :confval:`CREDENTIAL_DB` (ClickHouse,
  Trino; also on the *Connection* page of the admin console) points to the
  CA PEM file; on Ubuntu the installer additionally sets ``SSL_CERT_FILE``
  and ``REQUESTS_CA_BUNDLE`` for the workers, so a CA installed with
  ``update-ca-certificates`` works without it. See :ref:`db_ca_cert`.

- **Third-party license notices in every distribution** — the root of the
  desktop and server packages (and of the offline dependency bundle) now
  contains ``THIRD-PARTY-NOTICES.txt`` with the names, versions and license
  texts of the bundled open-source libraries.

- **Warehouse errors on the cube list are shown, not hidden** — when the
  server cannot read the ``olap_definition`` table of a database (no
  ``SELECT`` right, a lost connection, a wrong database name), Excel, MCP
  clients and the REST API now receive the warehouse's own error text
  (``Cannot read the list of cubes in database '…': …``) instead of an
  empty cube list. A database that simply has no ``olap_definition`` table
  is still listed with no cubes, as before. On StarRocks the **Test
  connection** button of the admin console reports a lost connection as an
  error instead of "no databases are visible". See :doc:`faq`.

- **MCP operators: totals from the engine** — ``top_n`` and
  ``compare_periods`` now take the grand total from the engine over the
  whole slice, so the total and the shares stay correct when ``limit`` cuts
  the breakdown. For a non-additive measure (an average, a distinct count,
  a ratio) ``top_n`` no longer reports shares and ABC classes — they have no
  meaning for such a measure — and returns ``additive: false`` with a note
  for the assistant. See :doc:`mcp`.

- **Drillthrough sees the full Jinja context** — cube and measure-group Jinja
  templates are now rendered for ``DRILLTHROUGH`` queries (a double-click on a
  PivotTable cell) with the same ``context`` object as regular queries: the
  user, their groups and the clicked cell's filters. Previously the context was
  empty, so cubes whose templates read ``context`` (for example row-level
  security by user group) failed to open detail rows. See :ref:`jinja_var`.

- **Native-typed levels no longer break the PivotTable** — when
  :confval:`CONVERT_FIELDS_TO_STRING` is ``false`` and a dimension level is a
  numeric column, databases that return the ``[All]`` totals as a mixed-type
  column (recent ClickHouse, StarRocks) caused a server-side sorting error.
  Fixed.

- **Search in the Excel filter dropdown is safe for any text** — the search
  string typed in the PivotTable filter is now escaped before it reaches the
  SQL query: a search containing an apostrophe (``O'Brien``) no longer fails,
  ``%`` and ``_`` are matched literally instead of acting as wildcards, and
  the text can no longer alter the query itself. The search condition is also
  combined with the role's :tag:`olap_access_filters` instead of replacing
  them, so searching a filtered field can no longer list values the role is
  not allowed to see.

- **Role access filters keep special characters in values** — values of
  :tag:`olap_access_filters` containing parentheses, commas or an apostrophe
  (written as ``''``, e.g. ``'O''Brien'``) are now parsed exactly as written;
  previously such values were silently distorted (``'X (old)'`` became
  ``X old``, ``'Smith, John'`` became two values), which could widen a
  ``not in`` restriction. ``IN`` / ``NOT IN`` written in upper case no longer
  crash cube processing, a malformed filter line now refuses to load the cube
  with a clear error instead of failing obscurely, and comment lines starting
  with ``--`` inside the filter block are skipped. See :ref:`cube_user_roles`.

- **Bearer requests are exempt from the CSRF guard** — ``/admin`` and
  ``/api`` requests that carry an ``Authorization: Bearer`` header (an
  OAuth token, an API token, packed credentials) are no longer subject to
  the cross-site check introduced in 2.1.0: a browser never attaches such a
  header by itself. Basic and SSO credentials remain guarded.

- **Filtering by a member the role cannot see gives an empty grid** — when a
  report filter, a slicer or a saved workbook selects a member that the
  user's :tag:`olap_access_filters` exclude (for example a region the role
  is not allowed to see), the PivotTable now shows an empty result with a
  zero total, as Analysis Services does. Previously Excel displayed the
  error "Sorry, functionality is not supported, but will be available soon".

------------------------------------------------------------

Version 2.1.2 — 2026-09-11
--------------------------

- **Two-stage SQL form** — a new shape of the generated SQL, enabled with
  :confval:`SQL_FORM` ``"two_stage"``: the fact table is filtered and
  aggregated on its own first, dimension names are joined to the small
  aggregated result afterwards. The database reads the fact table once
  without joins, and its own pre-aggregates (ClickHouse projections,
  StarRocks materialized views built by fact keys) can answer the query;
  on a one-billion-row ClickHouse table typical PivotTable queries went
  from seconds to well under a second. Results are identical to the
  legacy form. Measures that cannot be re-aggregated (``avg``, distinct
  counts) and measure groups that cannot be split fall back to the legacy
  form per query, automatically. Slicer queries that check which tiles
  have data use the two-stage form too. Filters on dimension attributes reach the
  fact table as key lists by default, or as joins inside the fact query
  (:confval:`FILTER_MODE` ``join_name``) for StarRocks materialized views
  built over fact and dimensions. Default stays ``legacy``. See
  :ref:`sql_form_two_stage`.

- **Analytical operators for AI assistants** — five new MCP tools next to
  ``query_cube``: ``compare_periods`` (two periods side by side, absolute and
  percentage change), ``top_n`` (ranking with shares and ABC classes),
  ``trend`` (time series with growth, moving average and outliers),
  ``variance_from_norm`` (deviation from a plan measure or from the peer
  average) and ``explain_change`` (why a measure changed: a drill-down
  through candidate dimensions to the values that drive the change, with an
  explicit "broad-based" verdict when no single driver exists). The
  assistant picks the tool and the fields, the engine computes
  the figures through the same cubes, security roles and cache as
  ``query_cube`` — no arithmetic left to the model. See :ref:`mcp_operators`.

- **Cube definition errors: the real cause instead of an empty "syntax
  problems" list** — when the server failed while building the field list of
  a cube whose definition had no errors, Excel showed "There are syntax
  problems in the cube definition" with no lines under it, and nothing
  reached the log. The original error is now logged and reported as is; the
  syntax-problem list is shown only when the definition really has errors.
  On the MCP path an AI assistant now also receives the ``Line N: …`` list
  instead of the bare heading.

- **OAuth: ``resource`` without the ``/mcp`` path is accepted** — some MCP
  clients send the RFC 8707 ``resource`` as the server's base URL
  (``https://server``) instead of the advertised ``https://server/mcp``; the
  sign-in window flashed and closed with ``invalid_target``. The server's
  base URL (its OAuth issuer, with or without a trailing slash) is now
  accepted on ``/oauth/authorize`` and ``/oauth/token`` and normalized to the
  canonical ``/mcp`` resource the token is bound to. Any other host or path
  is still rejected.

- **Database errors reach Excel as text** — when a query fails in the
  warehouse (a timeout, a memory limit, a type error), the PivotTable now
  shows the database's own message. Before, special characters in the
  message broke the XML response ("XML parse error" in Excel), and on
  StarRocks and Trino the failure was silently turned into an empty
  result that then stayed in the shared SQL cache until it expired.

- **Expanding hierarchies with subtotals off** — with subtotals and the
  grand total switched off, Excel sends "Expand to <level>" and the
  expansion of individual members in a different form of MDX; XLTable
  expanded only the first level of the hierarchy, so the PivotTable stayed
  collapsed or lost its expanded rows after a refresh or a filter change.
  Now every requested level and member is expanded, the same as with
  subtotals on. In the same situations collapsing one member could collapse
  its neighbour instead: the response did not mark expanded members as
  drilled, so Excel took the click for an expansion. Expanded members are
  now flagged, and collapse works on the member you click. "Expand to
  <level>" on a single member is fixed the same way: XLTable now answers
  Excel's request for a member's children with the real children, as
  Analysis Services does, instead of the member itself.

- **Slicers on Excel 2016 (MSI) after the September 2026 update** —
  Excel 2016 build 16.0.5569 asks for the slicer member count as
  ``<level>.members.count`` instead of ``.allmembers.count`` (Microsoft 365
  Click-to-Run builds keep the latter); XLTable rejected that form, and
  Excel silently cancelled the slicer after three retries. Both forms are
  accepted now. Also fixed: clearing a slicer selection ("Clear Filter")
  sent an empty query to the warehouse (on DuckDB this surfaced as
  ``'NoneType' object has no attribute 'df'``).

------------------------------------------------------------

Version 2.1.1 — 2026-09-01
--------------------------

- **Signed desktop distribution** — ``XLTable-<version>-setup.exe`` and
  ``XLTable.exe`` carry a code signing signature of **BR Systems LLP**
  (RFC 3161 timestamp), so Windows names the publisher instead of
  "Unknown publisher" and antivirus products can trust the files by
  signer. SmartScreen may still warn on the first runs of a fresh release
  while it builds up download reputation — the dialog now shows the
  publisher; see the note in :ref:`install_windows_desktop`.

- **Single sign-on with Active Directory on Linux** — Kerberos is
  terminated by an authenticating front (Apache ``mod_auth_gssapi`` or a
  Kerberos-capable load balancer) that passes the user name to XLTable;
  Excel on a domain-joined workstation connects without a password prompt,
  exactly like the Windows Server (IIS) deployment. Enabled by the new
  :confval:`TRUSTED_PROXY` key; the reference Apache configuration and the
  AD-side steps (service account, ``setspn``, ``ktpass``) are in
  :ref:`linux_sso`. XLTable never sees domain credentials in this
  deployment.

- **OAuth 2.1 for MCP clients** — the server edition is now its own
  authorization server: an AI application signs the user in through the
  browser (single sign-on behind IIS or the Apache front, otherwise the
  XLTable sign-in page), gets a Bearer token and refreshes it silently — no
  stored passwords. Standard MCP authorization: resource and server
  metadata, dynamic client registration, PKCE, refresh rotation,
  revocation; tokens are bound to the server and stored as hashes. Access
  rights and cube roles stay the user's own; the new **MCP access** admin
  page lists and revokes tokens. Basic and packed-Bearer credentials keep
  working. See :ref:`mcp_oauth` and :confval:`OAUTH`. The pilot flag
  ``allow_insecure_http`` also lets an application on a plain-HTTP address
  (LibreChat in a LAN) register its callback.

- **MCP: sample values for large dimension levels** — ``describe_cube`` no
  longer skips levels with many distinct values: it returns the first values
  and marks the level in ``sample_values_truncated``; the threshold is the
  new :confval:`MCP` ``sample_values_max`` setting (default 30).

- **The server address in a browser** now shows a short page — what this
  endpoint is, how Excel and AI assistants connect, links to the admin
  console and the documentation — instead of an empty XML response behind a
  password prompt. The server also serves a favicon and advertises its
  logo to MCP clients.

- **Ubuntu installer on Apache** — ``install_xltable.sh`` now sets up an
  Apache front (TLS on 443, load balancing across the worker processes)
  instead of nginx, with modes: ``--auth ad`` (single sign-on: keytab,
  ``mod_auth_gssapi``, :confval:`TRUSTED_PROXY` and the new
  :confval:`BIND_HOST` written automatically), ``--front none`` (your own
  load balancer), ``--front-only`` (change the timeout, certificate or
  mode without reinstalling). Existing installations keep their nginx
  front through ``update_xltable.sh``; ``--migrate-from-nginx`` moves them
  to Apache with a backup and ``--rollback`` returns. See
  :ref:`install_ubuntu`.

- **Domain login and password over HTTP Basic** — with
  :confval:`CREDENTIAL_ACTIVE_DIRECTORY` configured, a user missing from
  ``USERS`` is verified against the domain controller (LDAP bind, LDAPS
  with certificate validation when ``use_ssl`` is set) and authorized by AD
  group membership; repeated failures are throttled so a wrong password
  cannot lock the domain account. Group membership is resolved through
  nested groups (``nested_groups``). A name listed in ``USERS`` is always
  checked locally and never forwarded to AD.

- **Sessions are random tokens with a lifetime** — a user name is never
  accepted as a session id, and a session expires after
  :confval:`AUTH_CACHE_TIMEOUT`, after which the client re-authenticates
  transparently. After upgrading, open Excel workbooks re-authenticate on
  their next request without a prompt.

- **HTTPS is required for Active Directory sign-in** on Linux
  (:confval:`REQUIRE_HTTPS`, on by default when AD is configured), and the
  admin console rejects cross-site requests. Windows Server (IIS)
  deployments are unaffected.

------------------------------------------------------------

Version 2.1.0 — 2026-08-16
--------------------------

- **A clean console window at startup (XLTable Desktop)** — the free
  edition console now opens with a short human header (edition and
  version, "keep this window open", the admin console address, the cubes
  folder) followed by a single summary log line instead of the previous
  series of startup messages; the Excel connection breadcrumb moved to
  the admin console for good (Quick start / Connect Excel & AI). The
  files in the ``log`` folder still keep the full detailed log, and the
  server edition startup output is unchanged. See :ref:`start_page`.

- **Excel Slicers are now supported** — insert a slicer on any cube field
  (**Insert** → **Slicer**) and filter the Pivot Table by clicking tiles,
  just like with Analysis Services. Members with no data under the current
  measures are greyed out, role access filters apply to slicer tiles, and
  slicers on hierarchy levels work too. See :ref:`excel_slicers`.

- **Calculated fields can reference each other** — a calculated field
  expression may use the alias of another calculated field, in any order
  of declaration: ``(turnover * 100) as turnover_pct``. References are
  expanded into the underlying measure expression when the cube is built;
  circular references are rejected with a clear error, and the syntax
  check reports them too. See :doc:`cubes` — Calculated fields.

- **Role access filters support** ``not in`` — a role line
  ``<alias> not in ('v1', 'v2')`` hides the listed values instead of
  enumerating everything the role is allowed to see. The exclusion is
  enforced on every SQL query the server builds (pivots, filter member
  lists, Keep Only / Hide probes, drillthrough, MCP), so the hidden
  values never appear in results or dropdowns. See :doc:`cubes` — User
  roles, and :tag:`olap_access_filters`.

- **Every build is identifiable** — the version in the admin console
  header and on the status page, the ``/admin/ping`` reply and the first
  line of the log now carry a build stamp next to the version number:
  ``v2.1.0 (2026-08-27 6b9eeb4)`` is the build date and the source
  commit. Quote this whole string when contacting :doc:`support` — it
  tells exactly which build you are running even when several builds
  share a version number. Archive and installer names are unchanged.

- **The admin console got a visual overhaul** — a calm, dense console
  look in both editions: full-width layout, compact data tables, a
  monospaced face for data values and a live status line in the header
  (cubes, warehouse, serving address, edition and version at a glance).
  Every page carries a **Docs ↗** link to the matching section of this
  documentation. The cube list refreshes itself while the page is open,
  a parse error on the Cubes page comes with a plain-words hint, and
  **Save connection** checks the connection first. The connection
  instructions moved to a new **Connect Excel & AI** page of the Help
  section — present in both editions.

- **Named user seats moved to their own Seats page** — the seat registry
  (who occupies the licensed seats, with a per-seat Release button) now
  lives on the **Seats** page of the Administration section; the
  **License** page keeps the license details and the upload form. See
  :ref:`admin_panel`.

- **The Windows desktop distribution is now called XLTable Desktop** —
  the installer wizard, the *Apps & Features* entry and the Start menu
  shortcut use the new name. After updating over an existing installation
  the Start menu shortcut is called **XLTable Desktop** — the old
  **XLTable** shortcut is removed automatically. Nothing else moves: the
  executable stays ``XLTable.exe``, the installation folder, the cubes
  folder and the installer file name ``XLTable-<version>-setup.exe`` are
  unchanged.

- **The desktop executable is now ``XLTable.exe``** — the Windows desktop
  binary was renamed from ``main.exe`` and carries proper Windows file
  properties. If the old path is written anywhere — a shortcut, a
  scheduled task, a batch file, or the Claude Desktop extension — update
  it to ``XLTable.exe`` after upgrading. Server installations (Ubuntu,
  Windows Server/IIS) are not affected.

- **The Windows desktop distribution now ships as an installer** —
  ``XLTable-<version>-setup.exe`` installs into your user profile with
  **no administrator rights and no UAC prompt**, creates a Start menu
  shortcut and the cubes folder ``Documents\XLTable\cubes``. Updates
  install over the existing copy without touching ``settings.json``, the
  cubes, the cache or the logs; uninstall never deletes the cubes and by
  default keeps the settings too. Installed files trigger no SmartScreen
  warning. The portable zip remains available for locked-down
  environments. See :ref:`install_windows_desktop`.

- **Smoother first and repeated launch (free edition)** — quality-of-life
  fixes for the desktop server:

  - the cubes folder is created automatically at startup when missing;
  - starting ``XLTable.exe`` when the server is already running opens the
    admin console in your browser instead of failing with a port error;
  - if the port is taken by another program, the console prints a clear
    message with the port number and where to change ``SERVER_PORT`` —
    instead of a traceback;
  - the server finds its ``settings.json``, logs and cubes regardless of
    the folder it was started from (shortcuts, Task Scheduler, batch
    files);
  - a non-writable installation folder or a damaged ``settings.json`` is
    explained in plain words instead of a silent crash;
  - the ``.mcpb`` extension for Claude Desktop ships inside the
    distribution, so the download button on the Quick start page works
    out of the box.

- **Quick start page and automatic browser launch (free edition)** — on
  every interactive start the browser opens the admin console (the new
  **Quick start** page until the onboarding is complete, **Cubes**
  afterwards):
  a checklist of four steps (connect the warehouse → create the first
  cube → connect Excel → connect an AI agent). Every step turns green
  from real system facts — nothing is ticked manually — live, while the
  page is open; steps 3 and 4 are independent and open together. The
  *Connect an AI agent* step offers a choice of clients — **Claude
  Desktop** (recommended, one-click ``.mcpb``), **Copilot in VS Code**,
  **Claude Code**, a **local model** in LM Studio, or any other MCP
  client — each with short steps and a ready-to-copy config. A
  non-interactive start (service, scheduler) never opens a browser and
  prints the addresses to the console instead. See :ref:`start_page` and
  :ref:`AI clients <mcp_clients>`.

- **Unified admin console navigation** — the admin console switched from
  a tab strip to a left-side menu of sections (**Quick start**,
  **Connection**, **Cubes**, **Administration**, **Help**). The menu
  skeleton is the same in both editions; they differ only in which pages
  exist and in their mode (no **Cubes** section on the server edition,
  read-only Warehouse connection there). The open page is addressable
  via the URL hash (``/admin#cache``) and survives a browser reload. See
  :ref:`admin_panel`.

- **Cubes and Create cube pages in the admin console (free edition)** —
  the new **Cubes** page lists the cubes folder live, including the parse
  status of every ``.sql`` file — a broken cube shows the exact parser
  error in the browser instead of surfacing only as a failure in Excel.
  The new **Create cube** page is a web wizard over the same engine as
  ``XLTable.exe autogen``: filter the warehouse tables, pick one, review
  the proposed classification of every column, name the cube and save —
  the server picks it up instantly; an existing file is never overwritten
  silently. See :ref:`cube_autogen` and :ref:`admin_panel`.

- **Connection setup in the admin console** — the new **Connection**
  page. In the free desktop edition it is a full connection editor: pick
  the warehouse type, fill in the form, press *Test connection* and
  save — ``settings.json`` never has to be edited by hand, and the saved
  connection is applied without a restart. Passwords are write-only —
  never sent to the browser; an empty password field keeps the stored
  value. *Test connection* answers with a clear message (host
  unreachable / wrong credentials / "found N tables") instead of a stack
  trace. In the server edition the page is read-only diagnostics;
  editing stays in ``settings.json`` on the server. See
  :doc:`connection`.

------------------------------------------------------------

Version 2.0.19 — 2026-08-05
----------------------------

- **Fixed: unrelated errors no longer reported as cube syntax problems** —
  when a cube definition carried only warnings (e.g. ``--olap_drillthrough``
  referencing compound-aggregate measures or unknown fields), any unexpected
  processing error during a query was masked by the *"There are syntax
  problems in the cube definition"* message listing those warnings — looking
  like a random cube error that went away in a new workbook. Now the syntax
  problem list is shown only when the definition actually contains errors;
  otherwise the real error message is returned to Excel, and it is always
  written to the server log with a full traceback for diagnostics.

- **MCP server for AI assistants** — XLTable now speaks the Model Context
  Protocol: an AI assistant can list cubes, inspect dimensions and measures
  and run aggregated pivot queries through the same live instance, cubes and
  cache that serve Excel. Claude Desktop connects via a one-click Desktop
  Extension package (``xltable-<version>.mcpb``) that launches the built-in
  stdio bridge ``main.exe --mcp-bridge`` — no Node.js, no manual JSON
  editing; other MCP clients can use the bridge or the Streamable HTTP
  endpoint ``/mcp`` directly. The assistant works only through cubes — raw
  SQL access to the warehouse is never exposed. Available in both editions:
  the free desktop edition connects anonymously on the local machine; in
  the server edition ``/mcp`` requires Basic authentication with a user
  from ``USERS`` (same accounts and session cache as the Excel endpoint)
  and row-level security applies exactly as in Excel. MCP availability is
  a license feature flag (``"mcp": true``): a license without the flag
  disables MCP with a clear error while Excel keeps working; named seats
  stay counted per user regardless of the interface, so the MCP connection
  occupies the same seat as the user's Excel connection (one name = one
  seat). Cubes can come from the local folder or from the
  ``olap_definition`` catalog — with the database source the tools accept
  an optional ``database`` argument and a ``list_databases`` tool appears.
  Platforms whose authorization field only accepts Bearer tokens (e.g.
  Yandex AI Studio) can pass the same credentials as
  ``Bearer <base64 of user:password>``. For administrators the MCP path is
  as observable as the Excel path: with ``WRITE_LOG`` enabled each MCP
  request leaves request/response, SQL and context dumps in ``log`` and
  prints the familiar ``REQUEST``/``CONTEXT``/``SQL``/``RESULT`` blocks to
  the console; MCP queries share the SQL result cache and the metadata
  cache policy with Excel — a slice computed by the assistant opens
  instantly in Excel and vice versa. See :doc:`mcp`.

- **Cubes can be created from the chat** — with the folder cube source
  (``CUBE_SOURCE=folder``) the MCP server offers two more tools:
  ``list_warehouse_tables`` lists the tables and views of the connected
  warehouse (names only, filtered by a substring — the chat counterpart of
  the autogen wizard's table filter), and ``autogen_cube`` generates a cube
  from a single table with the same engine as ``main.exe autogen`` — the
  wizard, the direct call and the assistant are three fronts over one
  generator. The new ``.sql`` file lands in the cube folder and is live
  immediately: *“I have a table sales — make a cube and show me sales by
  month”* works in one chat, no console needed. An existing cube file is
  never overwritten silently — without an explicit ``overwrite=true`` the
  call fails and nothing changes (and MCP clients ask for confirmation
  before running the tool, since it writes). Open Pivot Tables keep the old
  cube metadata until refreshed — the assistant reminds the user to press
  **Refresh**. See :ref:`mcp_create`.

- **The assistant works alongside Excel** — because Excel and MCP share one
  live engine, the assistant sees what the user is looking at: the new
  ``get_pivot_context`` tool returns the layout of the user's last Pivot
  Table query (cube, row/column levels, measures, filters) together with a
  ready-made ``query_cube`` specification that reproduces the same slice —
  for prompts like *“explain this number”* or *“continue my analysis”*.
  The context is per user, survives closing the workbook, and is withheld
  with an explicit note if the cube or its fields have since become
  unavailable to the user (edited cube, changed security roles). Pressing
  **Refresh** in Excel now also marks the shared SQL cache as stale for the
  assistant, so after a refresh ``query_cube`` re-reads the warehouse
  instead of answering from a pre-refresh cache entry. See
  :ref:`mcp_pivot_context`.

- **Semantics for AI agents in the cube definition** — four optional tags let
  the cube author describe the model to an assistant instead of leaving it to
  guess from a bare schema: :tag:`olap_description` (what the cube is, its
  grain, the questions it answers — shown briefly by ``list_cubes`` and in
  full by ``describe_cube``), :tag:`olap_ai_instructions` (free-form
  instructions returned as written), and the field-level :tag:`description`
  (business meaning, units, caveats) and :tag:`synonyms` (alternative names
  separated by ``;``, complementing :tag:`translation`). On top of that,
  ``describe_cube`` returns **sample values of low-cardinality dimension
  levels straight from the engine** — the same query that fills a filter
  drop-down in Excel, so the values are never stale and always respect the
  user's row-level security. The tags are metadata for assistants only: Excel
  and the XMLA path ignore them, generated SQL does not change, and cube files
  stay portable between servers. Autogen now leaves an empty
  :tag:`olap_description` with a hint at the end of every generated cube.
  Cubes without the new tags work exactly as before. See
  :ref:`cube_ai_semantics` and :ref:`mcp_semantics`.

- **Free desktop edition (EDITION=free)** — a new ``"EDITION": "free"`` key
  in ``settings.json`` switches the server into the free single-user
  desktop mode: the endpoint listens on ``127.0.0.1`` only, Excel connects
  to ``http://127.0.0.1:<port>`` anonymously (no password), no license
  file is required, and cube definitions are always read from the local
  cube folder. Requests coming through a forwarded port (non-local
  ``Host`` / ``Origin``) are rejected — the free edition works only on the
  machine it runs on. Without the key the server behaves exactly as
  before. See :confval:`EDITION`.

- **Local cube definitions (CUBE_SOURCE=folder)** — the server can now read
  cube definitions from local ``.sql`` files instead of the
  ``olap_definition`` table: set ``"CUBE_SOURCE": "folder"`` in
  ``settings.json`` and put one file per cube into the folder set by
  ``CUBES_FOLDER`` (default ``cubes/`` — the same folder autogen writes to,
  so a generated cube is live immediately). The file content is the same
  definition text as in ``olap_definition`` — files move between the two
  modes unchanged, including row-level security and syntax checking. Files
  are re-read on every request: saving a file in any SQL editor makes the
  change visible in Excel right away. Excel sees a single catalog named
  ``Cubes``; cube SQL still runs through the configured warehouse
  connection. Without the new key the server behaves exactly as before.
  See :confval:`CUBE_SOURCE` and :ref:`cube_definition_storage`.

- **Fixed: number formats with several measures in one Pivot Table** — when
  two or more measures were placed in the **Values** area, cells lost the
  number formats set by the :tag:`format` tag and Excel displayed plain
  ``General`` numbers; with a single measure the format applied correctly.
  Formats now apply regardless of how many measures the report contains and
  of where the **Values** header is placed (columns or rows).

------------------------------------------------------------

Version 2.0.18 — 2026-07-29
----------------------------

- **Hierarchy filtering without parent levels (--filter_no_parents)** — by
  default, selecting a member deep inside a multi-level hierarchy filters the
  whole path: picking a quarter with the year expanded produces
  ``year = '2024' AND quarter = 'Q2'`` in the generated SQL. The new
  ``--filter_no_parents`` tag, placed on any level of a hierarchy in the cube
  definition, switches that hierarchy to filtering by the selected member
  alone (``quarter = 'Q2'``) — useful when a child member moves between
  parents over time (a product changes category, a store changes region) and
  filtering by the parent path would cut off its history. Enable it only on
  hierarchies where member values of every level are globally unique. Applies
  consistently everywhere a member filter is used: the pivot itself, report
  filters and slicers, Keep Only / Hide Selected Items, drill through and file
  export. See :doc:`reference`.

- **Export of large results to a CSV file** — when a Pivot Table layout is too
  detailed for the pivot size cap (``MAX_CELLS``), the full result can now be
  exported to a file instead: right-click → **Additional Actions** → **Export
  full table to CSV**. The browser opens a status page and the download starts
  automatically when the file is ready; the export is built in the background
  by streaming the query result straight to disk, so even multi-gigabyte
  results do not load the server memory. The file contains exactly what the
  pivot is configured to show — same fields, filters and expansions, with cube
  captions as column headers — but complete and without subtotal rows, so it
  can be safely aggregated further. Results larger than an Excel sheet
  (1,048,576 rows) are delivered as a ZIP archive. Repeated exports of an
  unchanged layout reuse the already-built file (kept 24 hours by default);
  pressing **Refresh** and exporting again rebuilds it with fresh data.
  Row-level security applies to the file the same way as to the pivot.
  Currently supported for ClickHouse. Enabled by the new ``EXPORT`` section in
  ``settings.json`` — without it, server behavior is exactly as before. See
  :ref:`excel_export` and :ref:`export_settings`.
- **Preview mode for heavy layouts (Data Output field)** — every cube of an
  export-enabled server gets a service **Data Output** field: putting it into
  the **Filters** area and selecting ``Preview: first 1000 rows`` shows the
  first rows of the detailed result while keeping the pivot fully editable —
  a way to shape a heavy layout on real data before exporting it. The preview
  returns plain data rows without totals — a faithful sample of the future
  file. See :ref:`excel_export`.
- **Cube autogeneration (autogen)** — a first-draft cube definition can be
  generated from a single table: ``main.exe autogen`` starts a console wizard
  (pick a database table, review how every column was classified and why),
  ``main.exe autogen <schema.table>`` generates without questions. Date
  columns become a ready Year→Quarter→Month→Day hierarchy, key-like and text
  columns become dimensions, numeric columns become SUM measures (price/rate
  columns — AVG), near-unique text is excluded, ``count(*)`` is always added.
  The result is a complete commented ``.sql`` definition file to paste into
  ``olap_definition`` and refine by hand. See :ref:`cube_autogen`.
- **Admin panel: export management** — the **Cache** tab shows current export
  jobs, files and their total size, with a **Clear Export Jobs and Files**
  button that also removes orphaned files and compacts the job registry. See
  :ref:`admin_panel`.

Version 2.0.17 — 2026-07-18
----------------------------

- **Named user licensing enforced with a seat registry** — the licensed user limit now counts *named* users instead of concurrent sessions. A licensed seat is assigned to a user on their first request and survives sign-outs, cache clears and server restarts; it is freed automatically after a period of inactivity defined by the license (30 days by default) or manually by an administrator. The **License** tab of the admin panel shows who occupies the seats, when each user was first and last seen, and provides a per-seat **Release** button. When all seats are taken, a new user gets a clear "Named user limit reached" message in Excel; existing users are unaffected. In multi-server deployments (``CACHE_BACKEND: redis``) the seat registry is shared by the whole cluster. See :ref:`admin_panel`.
- **Cache clearing API for ETL pipelines (POST /api/cache/clear)** — an external system can now clear the XLTable cache right after updating the warehouse data, so users get fresh numbers immediately instead of waiting out the cache TTL. Authorization by a dedicated Bearer token (new ``API_TOKENS`` setting — no admin password in pipeline scripts) or by admin credentials. The ``scope`` parameter selects what is cleared: ``sql`` (default — shared query results only, sessions and cube metadata untouched), ``metadata`` (plus cube definitions, users stay signed in) or ``all``. With ``CACHE_BACKEND: redis`` one call clears the whole cluster. See :ref:`cache_api`.
- **SQL results are cached once and shared between users** — previously query results were cached per user session, so a department opening the same dashboard sent the same SQL to the database once per user; now an identical SQL query is executed once per ``SQL_CACHE_TTL`` (600 seconds by default) and every other user gets the result from the cache within milliseconds. Excel **Refresh** keeps its meaning: the user who presses it bypasses the cached entries obtained before the refresh and — once the data is re-read — updates them for everyone; other users keep using the cache. Row-level security is unaffected: per-user access filters are part of the generated SQL text, so users with different permissions never share results. With ``CACHE_BACKEND: redis`` the cache is shared across all servers of the cluster. Cache size is capped (``SQL_CACHE_MAX_MB``, LRU eviction; ``SQL_CACHE_MAX_RESULT_MB`` per result), the feature can be turned off with ``SQL_CACHE_ENABLED: false``, and the admin panel shows entry count, size and hit rate. See :ref:`refreshing_data`.
- **Query marker in database logs for all connectors** — every SQL query now starts with a ``/* user:<name>, app:xltable */`` comment (previously only ClickHouse tagged queries, via ``log_comment``), so database administrators can find XLTable queries — and see which user requested the data — in the query history of any supported database: ClickHouse ``system.query_log``, Greenplum ``pg_stat_activity``/server log, StarRocks audit log, Trino ``system.runtime.queries``, Snowflake ``QUERY_HISTORY``, Databricks ``system.query.history``, BigQuery ``INFORMATION_SCHEMA.JOBS``. Ready-to-use history queries per database are in the FAQ. The ClickHouse ``log_comment`` marker is kept unchanged.
- **Query timeout for all connectors (query_timeout)** — the ``query_timeout`` parameter in ``CREDENTIAL_DB`` (maximum execution time of a single database query, in seconds; 300 by default) is now honored by every connection type, not only ClickHouse. Where the database supports it, the query is cancelled server-side (Snowflake ``STATEMENT_TIMEOUT_IN_SECONDS``, Databricks ``STATEMENT_TIMEOUT``, Greenplum ``statement_timeout``, Trino ``query_max_execution_time``, StarRocks ``query_timeout``, BigQuery job timeout); for embedded DuckDB the query is interrupted by XLTable itself. See :ref:`database_connections`.
- **Cancelling a running query works in all connectors** — when a refresh is interrupted in Excel (pressing ``Esc``), the server now cancels the query in the database instead of letting it run to completion. Previously only the ClickHouse connector supported this; now the query is cancelled server-side in Greenplum (``pg_cancel_backend``), StarRocks (``KILL QUERY``), Trino (``system.runtime.kill_query``), Snowflake (``SYSTEM$CANCEL_QUERY``) and BigQuery (job cancellation) — for these databases Cancel works across worker processes and servers, same as for ClickHouse. Databricks and embedded DuckDB have no server-side kill command, so the query is interrupted in-process: cancellation applies when the Cancel request reaches the same server process that runs the query.
- **Admin panel: SQL cache statistics reset** — the **Cache** tab got a **Reset stats** button that starts the hit/miss counters of the shared SQL result cache from zero without touching the cached entries. The counters deliberately survive restarts and cache clearing, so the button is the way to measure the cache hit rate over a chosen period. See :ref:`admin_panel`.
- **Snowflake key-pair authentication** — the Snowflake connector now supports the authentication method Snowflake recommends for service accounts after deprecating single-factor password sign-ins: specify ``private_key_path`` (and ``private_key_passphrase`` for an encrypted key) in ``CREDENTIAL_DB`` to authenticate with an RSA key pair. A programmatic access token (PAT) can still be passed in the ``password`` field, and existing password-based configurations keep working unchanged. See :ref:`database_connections`.

Version 2.0.16 — 2026-07-10
----------------------------

- **DuckDB Connector** — added support for DuckDB as a data source. DuckDB is embedded: the whole database is a single file next to XLTable — no database server to install, which makes it the fastest way to try XLTable or to serve small and medium datasets. Cubes can also be built directly on top of Parquet/CSV files via ``read_parquet()`` / ``read_csv()`` in the cube definition. See :doc:`duckdb_sample`.
- **Multi-server deployments (CACHE_BACKEND: redis)** — several XLTable servers can now share one cache through Redis and work behind a load balancer (e.g. nginx) with no sticky sessions: a session opened through one server is valid on all of them, a running query can be cancelled through any server, the licensed user limit is counted across the whole cluster, and cache management in the admin panel of any server applies to all. The default single-machine cache is unchanged. See :ref:`install_multi_server`.

Version 2.0.15 — 2026-07-04
----------------------------

- **Parallel worker processes on Linux (concurrency)** — the Ubuntu installer now starts several server processes behind nginx load balancing (one per CPU core, up to 4 by default; configurable with ``XLTABLE_INSTANCES``). Heavy reports from many concurrent users are built in parallel instead of queueing on a single CPU core; all processes share one cache and one ``settings.json``. Existing installations pick this up by re-running ``install_xltable.sh``.
- **Worker threads and port settings (SERVER_THREADS, SERVER_PORT)** — the number of worker threads of one server process is now configurable (default raised from 8 to 16, so more database queries stay in flight simultaneously), as is the listening port (``SERVER_PORT``, or the ``OLAP_PORT`` environment variable used by the multi-process setup).
- **Result cache size cap (RESULT_CACHE_MAX_MB)** — query results larger than the configured size (16 MB by default) are no longer stored in the shared result cache: under concurrent load, writing huge cached responses made all worker processes queue on the cache database; such results are cheaper to rebuild. Also sped up the assembly of very large XMLA responses.
- **Collapse / Expand Entire Field** — the Pivot Table context-menu commands **Expand/Collapse → Collapse Entire Field** and **Expand Entire Field** are now supported in all combinations, verified against SSAS traces, both for separate nested fields and for levels of a multi-level hierarchy: collapsing a whole nested field, expanding an entire field or hierarchy level (all items at once), expanding a single item of a collapsed field back (only that item shows the nested field) and collapsing single items of an expanded field. A collapsed field is not queried at all — its table is not scanned or joined until the field is expanded again.
- **Keep Only / Hide Selected Items** — the Pivot Table context-menu commands **Filter → Keep Only Selected Items** and **Hide Selected Items** are now supported, including items of multi-level hierarchies. Excel's service query for the hierarchy position of the selected items (``__XlItemPath`` / ``__XlSiblingCount`` / ``__XlChildCount``) is answered the same way as by SSAS.
- **Large dimension filters** — Keep Only / Hide Selected Items works on dimensions with tens of thousands of members, verified against an SSAS trace with 20,000 items: the full member list is returned to Excel (capped by the new ``MAX_FILTER_MEMBERS`` setting, 100,000 by default), member filters are generated as compact SQL ``IN (...)`` lists instead of ``OR`` chains, and the ClickHouse connector automatically raises ``max_query_size`` for oversized queries (the default 256 KB parser limit rejected large filter lists).
- **Result limit in cells (MAX_CELLS)** — the result size limit is now measured in cells of the pivoted table (row combinations × column combinations × measures) instead of rows, with a default of 100,000 — the same way SSAS limits oversized results. The legacy ``MAX_ROWS`` setting is still accepted. A separate, clear message is returned when the columns area exceeds the Excel sheet limit of 16,384 columns.
- **XMLA diagnostics (DUMP_XMLA)** — new setting that dumps every raw XMLA request and response to the ``log`` folder, for diagnosing Excel/XMLA protocol issues.
- **Automatic log cleanup (LOG_RETENTION_DAYS)** — log files older than the configured number of days (14 by default) are now removed automatically.
- **Overload protection (OVERLOAD_GUARD)** — when the server host runs out of memory, CPU or disk space (configurable thresholds), data queries are rejected with a clear "Server is overloaded" message in Excel instead of being forwarded to the database. Metadata requests still pass, so cube connections stay alive.
- **Metadata cache TTL (METADATA_CACHE_TTL)** — cached cube definitions, schema lists and query results now expire after a configurable period (600 seconds by default), so an edited cube is picked up automatically without clearing the cache.
- **Hot reload of settings.json** — configuration changes are picked up automatically within a few seconds of saving the file, without a service restart. A file with a JSON syntax error is ignored (the previous configuration keeps working) and logged.
- **Cache follows settings.json** — database credentials are no longer stored in the cache (they are read from the live configuration on every request), and the cache is cleared automatically whenever the configuration content changes — on hot reload or on service start. A service started with an incorrect configuration no longer requires a manual cache clear after the fix.
- **Authorization cache timeout (AUTH_CACHE_TIMEOUT)** — cached authorizations of local users now expire the same way as Active Directory ones; the new setting applies to both (``LDAP_CACHE_TIMEOUT`` is kept as a legacy fallback).
- **Admin panel: cache management** — new per-user cache overview with last-activity times, a **Sign out** button for a single user, and a **Clear Metadata Cache** action that applies cube changes without signing users out.

Version 2.0.14 — 2026-07-01
----------------------------

- **Drillthrough** — double-clicking a Pivot Table cell now returns the underlying detail rows. Detail columns are configured per measure group with the new ``olap_drillthrough`` tag in the cube definition.
- **New Jinja context** — expanded the Jinja rendering context available in cube definitions with additional variables for building dynamic query logic.
- **Debug console** — new debug console for inspecting rendered SQL, Jinja context and query execution, making cube development and troubleshooting easier.

Version 2.0.13 — 2026-06-18
----------------------------

- **Extended Jinja context** — Jinja templates now receive additional context variables (``user``, ``now``, ``request`` and per-source SQL fragments) for row-level security and dynamic query logic.
- **SQL and XML escaping** — hardened escaping of user names, member values and identifiers across all connectors to prevent SQL injection and malformed XMLA responses.
- **Many-to-many fix** — corrected SQL generation for ``many-to-many`` relationships.
- **Connector fixes** — multiple fixes across database connectors, including ``ILIKE`` support for BigQuery.
- **MCP connector (in development)** — early support for an MCP connector, currently under active development.

Version 2.0.12 — 2026-05-22
----------------------------

- **Greenplum Connector** — added support for Greenplum as a data source.
- **HTTP gzip compression** — server HTTP responses now support gzip compression, reducing the amount of data transferred.
- **Faster XMLA response building** — significantly improved performance when generating XMLA responses with a large number of rows.

Version 2.0.11 — 2026-04-01
----------------------------

- **Databricks Connector** — added support for Databricks as a data source.
- **OLAP cube syntax validation** — new function for validating cube definition syntax before loading.
- **Windows 10 and 11 support** — added the ability to run on Windows 10 and 11 operating systems.

Version 2.0.10 — 2026-03-19
----------------------------

- **StarRocks Connector** — added support for StarRocks as a data source.
- **Admin Panel** — new web-based interface for managing server configuration.
- **Part-source parameter** — added ``part-source`` attribute for defining tag relationships in cube configuration.
- **Jinja context variables** — cube definitions now support Jinja templating with context variables.
- **Improved logging** — enhanced diagnostic output across all supported connectors for easier troubleshooting.
