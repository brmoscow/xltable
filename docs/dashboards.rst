.. _dashboards:

Dashboards built by AI
======================

An AI assistant connected to XLTable through :doc:`MCP <mcp>` can build a
dashboard on your cubes and publish it on the XLTable server. You ask in
plain words — "build a sales dashboard for November on the Demo Sales cube" —
and get a link. The dashboard is live: it queries the cubes every time it is
opened, and every viewer sees the data their own access rights allow.

Nothing leaves your server. The dashboard document is stored in a folder on
the XLTable server, the page is served by XLTable, and the data is read from
your warehouse through the same cubes Excel uses.

How it works
------------

A dashboard is one JSON document with these parts:

- **datasets** — named queries to the cubes, declared in advance (up to 30).
  A dataset takes the arguments of the ``query_cube`` tool except
  ``database``: a cube, dimension levels, measures, filters and a row limit;
- **page** — an HTML page written by the assistant: layout, charts, tables
  and text in any form (up to 1 MB);
- **params** — the filter values the page can change, with their default
  values: a string, a number or a list of them. A dataset filter uses a
  param by listing ``"{{name}}"`` as an item of its values; an empty list
  means "no filter";
- **source** — the database of the cubes, needed only when the server has
  several databases;
- **title**.

The page does not query the server. It asks for a dataset by name, XLTable
takes the query from the saved document and runs it on behalf of the person
viewing the dashboard — with the roles and access filters of the cube applied
(see :ref:`cube_user_roles`). The page runs in an isolated frame inside the
XLTable page: it has no network access, loads nothing from outside (scripts,
styles, fonts and images are inline), cannot reach the rest of the page and
cannot open a peer-to-peer (WebRTC) connection.

To change a filter the page calls ``xl.setParams``; it then asks for the
datasets again and they are queried with the new values.

Building a dashboard
--------------------

#. Connect your assistant to XLTable (:doc:`mcp`).
#. Ask it for a dashboard on a cube. The assistant reads the cube, explores
   the data, writes the document, checks it on the server and saves it.
#. Open the link the assistant returns, and ask the assistant for changes in
   the same conversation — it updates the same dashboard.

You can start from the Pivot Table you have open in Excel: *“make a dashboard
from my pivot”*. The assistant calls ``get_pivot_context`` (see
:ref:`mcp_pivot_context`), takes the cube, the fields and the filters of your
last Pivot Table query and declares the same slice as a dataset, so the
dashboard shows the figures your Pivot Table shows; the filters of the pivot
can become filters of the dashboard. The context is per user: the assistant
sees your own last pivot, not anyone else's.

The assistant uses four tools:

.. list-table::
   :header-rows: 1
   :widths: 25 75

   * - Tool
     - Purpose
   * - ``get_dashboard_guide``
     - The document format, what the page can use and the rules.
   * - ``check_dashboard``
     - Runs every dataset with the author's access rights and the default
       param values, and returns per dataset the row count, the columns and
       the first rows, or the error. Inspects the page for datasets it
       requests but the document does not declare, and for addresses that
       will not load, and for constructs the frame blocks (see below). Saves
       nothing.
   * - ``save_dashboard``
     - Creates a dashboard, or replaces an existing one when given its
       ``id``, and returns its link.
   * - ``get_dashboard``
     - Returns a saved document for editing by ``id``, or the list of
       dashboards with their links.

The link is built from the :confval:`PUBLIC_URL` setting when it is set and
from the address of the request otherwise: set :confval:`PUBLIC_URL` when the
server sits behind a proxy and users reach it by another address.

If a page script fails, the dashboard shows the error above the page, so it
can be passed to the assistant to fix.

Rules for page scripts:

- only plain inline ``<script>`` blocks run; they run in order as one program,
  after all the markup is in place;
- handlers in tags (``onclick="..."``), ``javascript:`` addresses and
  ``<script type="module">`` do not work: use ``addEventListener``;
- scripts in nested ``iframe`` elements do not run.

What the frame blocks is shown above the dashboard and reported by
``check_dashboard`` with the line number.

What a dashboard consists of
----------------------------

A dashboard is one document: a title, the database, the declared filters
(``params``) with their default values, the named datasets, and the page.
Each dataset is a cube query with the arguments of the ``query_cube`` tool
(cube, dimensions, measures, filters and an optional ``limit``), without
``database`` — the database is given once in ``source``. The page is a
complete HTML document written by the assistant, shortened here:

.. code-block:: json

   {
     "title": "Sales: November 2026",
     "source": {"database": "demo"},
     "params": {"region": []},
     "datasets": {
       "monthly": {"cube": "Demo Sales", "dimensions": ["Month"],
                   "measures": ["Sales Amount", "Profit"]},
       "stores": {"cube": "Demo Sales", "dimensions": ["Store"],
                  "measures": ["Sales Amount"], "limit": 20,
                  "filters": [{"level": "Region", "type": "in",
                               "values": ["{{region}}"]}]}
     },
     "page": "<!DOCTYPE html>..."
   }

The rules:

- names of datasets and params consist of letters, digits and ``_``, do not
  start with a digit and have at most 64 characters;
- ``{{name}}`` stands for a filter only as a whole item of a filter's
  ``values``; a list value is expanded in place;
- an empty list as the value of a param means no filter ("all");
- a dashboard has up to 30 datasets, and the page is up to 1 MB.

The page uses these functions:

- ``xl.data(name)`` — the rows of a declared dataset, queried with the
  current filter values;
- ``xl.params()`` — the current filter values;
- ``xl.setParams({...})`` — changes the values of declared filters;
- ``xl.onChange(fn)`` — calls ``fn`` after a change, so the page can redraw;
- ``d3`` — the chart library, built in and available as a global.

The page cannot send its own queries or load anything from the network. The
assistant gets the full description from ``get_dashboard_guide``.

Opening and sharing
-------------------

A dashboard opens at ``/dashboards/<id>``. Dashboards appear on the **Reports**
page (``/reports``) in the same list as the pivot reports, marked
**Dashboard** in the **Type** column (pivot reports are marked **Pivot**); the
list shows your own reports and dashboards (an administrator sees everyone's).
The **⋯** menu of a dashboard row has **Open**, **Copy link** and **Delete**.

Any user signed in to the server may open a dashboard by its link; the owner
or an administrator (:confval:`ADMIN_GROUPS`) replaces and deletes it. Because
the data is queried for each viewer, a user without access to a cube gets an
error or an empty dashboard, never someone else's figures.

The **Sources** button on the dashboard page shows the datasets behind it:
the cube, the fields and the filters of each dataset, and when it was last
loaded by the page, how many rows came back and how long it took.
**Copy link** copies the address of the dashboard.

Settings and licensing
----------------------

Dashboards are stored as JSON files in :confval:`DASHBOARDS_FOLDER`. Viewing
dashboards and the API are part of the web reports option of the license
(``web``); the assistant tools are listed when the license includes web
reports, and they are used over the MCP connection, which is the MCP option of
the license. The free edition has all of it. The documents are also available
through :doc:`the API <api>`.
