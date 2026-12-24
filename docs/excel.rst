Connecting Excel
================

XLTable exposes a standard XMLA endpoint, so connecting Excel to XLTable
is identical to connecting to Microsoft SQL Server Analysis Services (SSAS).

Excel works with XLTable the way it works with SSAS — Pivot Tables, slicers,
named sets, MDX formulas and more. The exceptions are noted on this page:
the Power Query importer (step 2 below) and timelines (see `Slicers`_).

------------------------------------------------------------

Adding an Analysis Services data source
----------------------------------------

1. Open Excel.
2. Go to **Data** → **Get Data** → **From Database** → **From Analysis Services**
   (not the neighbouring *…SQL Server Analysis Services Database (Import)*
   item — that Power Query importer hangs on connect).

   In older Excel versions: **Data** → **From Other Sources** → **From Analysis Services**.

3. In the **Server name** field, enter the XLTable server address: ``http://your_server_ip``

   The server listens on port 5000 by default, so unless it is behind a proxy
   include the port in the address — for example ``http://127.0.0.1:5000`` when
   Excel runs on the same machine as the server, or ``http://your_server_ip:5000``
   over the network.

   .. note::

      Prefer ``127.0.0.1`` or a real host name over ``localhost``. On Windows,
      ``localhost`` resolves to IPv6 first; if the server only listens on IPv4,
      every request waits for the IPv6 attempt to time out, adding about
      2 seconds of latency.

4. In the **Log on credentials** section, select **Use the following User Name and Password**
   and enter the credentials configured in ``settings.json``.

   If Active Directory integration is enabled, select **Use Windows Authentication** —
   Excel will use the current domain session credentials automatically.

5. Click **Next**.

6. Select the database and cube from the list.

7. Click **Finish**.

Excel will create a new Pivot Table connected to XLTable.

------------------------------------------------------------

.. _connection_file:

Sharing a connection file (.odc)
--------------------------------

Instead of having every user go through the wizard above, an administrator
can prepare a **connection file** (Office Data Connection, ``.odc``) for each
cube once and give it to users. The file holds the server address, the
database and the cube; a user opens it and gets a PivotTable on that cube
straight away, without typing the server or picking the cube.

**Create the file** (once per cube):

1. Run the wizard from `Adding an Analysis Services data source`_. On the
   **Select Database and Table** step choose the database, keep
   **Connect to a specific cube or table** checked and select the cube.
2. On the last step, **Save Data Connection File and Finish**, give the
   file a clear name (for example ``XLTable - Sales.odc``) and, optionally,
   a description and a friendly name — users see them in the list of
   connections. Click **Finish**. The file is saved to
   ``Documents\My Data Sources`` by default.

   A connection made earlier can be saved as well: **Data** →
   **Queries & Connections**, open the connection's **Properties**, and on
   the **Definition** tab click **Export Connection File**.

3. To make a file for another cube of the same database, copy the
   ``.odc`` file and replace the cube name in its ``<odc:CommandText>``
   element with a text editor (the database is ``Initial Catalog`` in
   ``<odc:ConnectionString>``).

**Distribute the files.** Put them in a network folder or a SharePoint
library that users can read but not change. A user either opens the file
from there (double-click) or adds it in Excel: **Data** → **Existing
Connections** → **Browse for More…** → select the file → **Open**. Copied
into the user's ``Documents\My Data Sources`` folder, the files appear in
the **Existing Connections** list. In the **Import Data** window that
follows, choose **PivotTable Report** and click **OK**.

What to keep in mind:

- **Use the address users connect by.** With Active Directory single
  sign-on this is the server's DNS name over ``https://``
  (``https://olap.company.local/``), not an IP address — see
  :ref:`linux_sso`.
- **With Active Directory the file is the same for everyone.** Choose
  **Use Windows Authentication** when creating it: the file holds no
  credentials, every user signs in as themselves, and what they see is
  decided by their groups — database visibility
  (:confval:`GROUP_DATABASES`) and :ref:`cube roles <cube_user_roles>`. A
  user whose groups do not give access to the file's database or cube gets
  an access error when opening it.
- **With a username and password, do not save the password in the file.**
  The wizard offers **Save password in file**; the password is then stored
  in the ``.odc`` file unencrypted and anyone who can read the file can
  use it. Leave it unchecked — Excel asks for the password when the
  connection is opened.
- **The file is a template.** A workbook created from it keeps its own copy
  of the connection, so moving or editing the ``.odc`` file later does not
  break existing workbooks. To make workbooks pick up changes of the file
  on refresh (a new server address, for example), check **Always attempt
  to use this file to refresh data** on the last wizard step.

------------------------------------------------------------

Authentication modes
---------------------

Basic authentication (username and password)
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Used when ``USERS`` are defined in ``settings.json``.

Select **Use the following User Name and Password** in the connection wizard
and enter the credentials from the ``USERS`` section of ``settings.json``.

Active Directory (Windows authentication)
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Used when ``CREDENTIAL_ACTIVE_DIRECTORY`` is configured in ``settings.json``.

Select **Use Windows Authentication** in the connection wizard.
Excel will use the current domain session credentials automatically —
no username or password needs to be entered manually.

.. note::

   Workbooks created against XLTable 1.0 may use the address
   ``http://your_server_ip/ad``. This path is kept as an alias of the
   root address, so existing connections keep working after an upgrade —
   no need to reconfigure them.

------------------------------------------------------------

Connection string (advanced)
------------------------------

If you need to connect programmatically or configure the data source manually,
use the following OLEDB connection string:

.. code-block::

   Provider=MSOLAP;Data Source=http://your_server_ip;Initial Catalog=;

Replace ``http://your_server_ip`` with the actual server address.

This connection string is used by Excel through the MSOLAP provider.
Of the XMLA clients, XLTable currently targets Excel.

------------------------------------------------------------

.. _refreshing_data:

Refreshing data
----------------

Pivot Table data is refreshed on demand:

- Right-click the Pivot Table → **Refresh**
- Or use **Data** → **Refresh All**

XLTable executes SQL queries against the database on refresh, with two
levels of caching that reduce database load: each session keeps its
already-built responses, and SQL query results are shared between users, so
repeated report views are served from the cache within milliseconds. How
the cache is organized, its TTLs and the ways to clear it are described in
:doc:`cache`.

Pressing **Refresh** always gives the pressing user fresh data: cached
results obtained before the refresh are bypassed for that user and, once
re-read from the database, updated for everyone else as well. Users who do
not press Refresh keep being served from the cache until its TTL expires.

Refresh also picks up changes to the cube definition itself — a new
measure, dimension or translation appears in the PivotTable field list
without closing and reopening the workbook. The server moves the cube
version forward on **Refresh**, so Excel re-reads the cube structure at
exactly that moment instead of relying on the copy cached inside the
workbook.

The field list follows the display language of Office when the cube author
has provided field names in several languages: the same workbook shows
English captions to a user with English Office and Kazakh ones to a user
with Kazakh Office, and switches on **Refresh** when it moves between them.
See :ref:`cube_field_languages`.

------------------------------------------------------------

.. _excel_slicers:

Slicers
-------

Slicers work the same way as with Analysis Services: select the Pivot Table,
choose **Insert** → **Slicer**, pick a field, and click tiles to filter.

The slicer shows the field's members in cube order, with members that have no
data under the current measures greyed out at the end of the list. Role access
filters apply: values hidden from the user by ``--olap_access_filters``
(including ``not in`` exclusions) never appear on slicer tiles. Slicers on
hierarchy levels are supported too — a slicer on ``Quarter`` lists each
quarter under its year. A slicer on a field that also sits in the report
filter area stays in sync with it: picking a tile updates the filter, as in
Analysis Services.

**Slicer Settings.** The three check boxes for items with no data in
**Slicer Settings** (right-click the slicer) work as with Analysis Services,
for a slicer on a plain field and on a hierarchy level, and are saved with
the workbook:

- **Hide items with no data** — tiles without data under the current
  measures and filters are not shown.
- **Visually indicate items with no data** — tiles without data are greyed
  out (on by default).
- **Show items with no data last** — greyed tiles go to the end of the list
  (on by default). Clear it to keep all tiles in cube order.

**Slicers on a large warehouse.** To grey out or hide the tiles without
data, Excel asks after every filter change which members of the slicer have
data under the current measures and filters, and XLTable answers with a
query against the fact table. On a large fact table this query can take
longer than the PivotTable itself. To turn the check off, open **Slicer
Settings**, leave **Hide items with no data** cleared and clear **Visually
indicate items with no data**. The slicer then lists all members of the
field in cube order; the list is read from the dimension table, and a filter
change does not query the fact table for the slicer. Role access filters
still apply and tiles filter the PivotTable as before. With slicers on
several levels of a hierarchy, clear the check box in each of them.

.. note::

   **Timelines** (**Insert** → **Timeline**) are not supported yet: cube
   fields are served as text, so Excel reports that the PivotTable has no
   date fields. Use a slicer on the date hierarchy instead.

------------------------------------------------------------

.. _excel_drillthrough:

Drill through to detail rows
----------------------------

**Double-click any value cell** in a Pivot Table to drill through. Excel opens a
new sheet listing the underlying detail rows behind that aggregated value — the
individual records that were summed into the cell.

Excel itself blocks drill-through in a few cases, and the request never reaches
the server: a subtotal cell while an axis field is filtered, and any cell while
a report filter or slicer has more than one value selected. Drill into a specific
value cell with a single-value filter context to see the detail rows.

The columns shown are configured per measure group in the cube definition with the
``olap_drillthrough`` tag (see :ref:`drillthrough`). The cell's row, column and
slicer context is applied automatically as a filter, so you only see the rows that
make up that specific cell. The number of rows is capped by the drillthrough limit
Excel sends with the request.

Drill through is available on measures. Calculated fields cannot be drilled —
double-clicking such a cell returns a message instead of data, because a calculated
field has no single set of underlying rows.

------------------------------------------------------------

Working with large results
--------------------------

A Pivot Table result is capped in size (100,000 cells in the shipped
configuration, set by ``MAX_CELLS`` — the same way SSAS limits oversized
results). When a layout is too detailed to fit, the
detailed result can be previewed right in the pivot or exported in full to a
CSV file — see :doc:`export`.

------------------------------------------------------------

Filtering by selected items
---------------------------

Besides the field filter dropdown, Pivot Table items can be filtered directly
from the selection: select one or more items in the Pivot Table, right-click and
choose **Filter** → **Keep Only Selected Items** or **Hide Selected Items**.

Both commands work the same way as with SSAS, including items of multi-level
hierarchies. Excel first asks the server for the hierarchy position of each
selected item and then applies the resulting filter to the field.

.. note::

   Items of a field come in the order the server returns them — alphabetical by
   text, the same as with Analysis Services. Dates in ISO form and month names
   with a number sort naturally; see :ref:`member_order` for the cube-side
   recipes.

------------------------------------------------------------

.. _excel_unsupported_filters:
.. _excel_pivot_filters:

Label Filters, Value Filters and Top 10
---------------------------------------

**Label Filters**, **Value Filters** and **Top 10** of the field filter menu
work on any field of a PivotTable — in rows or in columns, on a separate
field or on a level of a hierarchy — and together with items selected in the
list, the filter area and slicers.

- **Label Filters** — every item of the dialog: *equals*, *begins with*,
  *ends with*, *contains*, *greater than*, *between* and their negations.
  The caption is compared as text, and letter case does not matter:
  ``east`` finds ``East Mall``.
- **Value Filters** — *equals*, *does not equal*, *greater than*,
  *less than*, *between*, *not between* on any measure of the cube, including
  a calculated measure and a measure that is not in the **Values** area.
- **Top 10** — the first or the last items by count, by percent or by sum of
  a measure.

Subtotals and the grand total are computed over the items that remain after
the filter.

**A filter on a field below another field.** With ``Region`` and ``Model`` in
rows, a Value Filter on ``Model`` — *Sales Quantity greater than 4,800* —
tests every pair of a region and a model: a model stays under the regions
where it sold more than 4,800 and disappears under the others. **Top 10**
selects inside each item of the fields above: *Top 2* on ``Model`` keeps the
two best models of every region, and they may differ from region to region.
On a level of a hierarchy the selection goes inside each parent: *Top 1* on
``Quarter`` keeps the best quarter of every year. With three fields the
filter on the third one works on the combinations of all three.

**Several filters.** Filters apply in the order they were created, and each
next filter sees the result of the previous ones: with *Top 3* on ``Model``
created first and *greater than 15,000* on ``Region`` created second, the
region total is compared after only three models are left in it.

What is not supported — Excel shows a message, and the PivotTable keeps its
previous state:

- the PivotTable option **Include Filtered Items in Totals** (**Design** →
  **Subtotals**) — turn it off;
- **Date Filters**;
- a Value Filter or Top 10 on the second or a deeper field of rows or
  columns when that field, or a field above it, is a
  :ref:`many-to-many <m2m_totals>` level — move the filtered field to the
  first position or select the items in the list;
- a Value Filter or Top 10 on the second or a deeper field when the
  PivotTable has a measure that is not related to one of these fields —
  stock without dates next to ``Store`` and ``Year`` — remove the measure or
  select the items in the list.

Good to know:

- Items with no value of the filter measure are left out. Analysis Services
  counts an empty value as zero, so a condition that zero satisfies — *less
  than 100*, *does not equal 5* — keeps such items there and does not keep
  them in XLTable.
- A Value Filter that more than :confval:`MAX_FILTER_MEMBERS` items pass, and
  a Top 10 on a field with more than :confval:`MAX_FILTER_MEMBERS` items that
  have data (for a field below other fields — combinations of items), get a
  message instead of data. Narrow the PivotTable with other filters first or
  raise the setting.

------------------------------------------------------------

.. _excel_unsupported_expressions:

Requests that are not supported yet
-----------------------------------

XLTable answers the requests an Excel PivotTable sends: items selected in
filters, fields on rows and columns, expanding and collapsing, drill-through.
When a request contains an expression outside this set, the server answers
with the message *This request is not supported yet* instead of data, and
writes the expression it did not recognise to the server log. The message
appears in these cases:

- **Cube formulas with sets** — ``CUBESET``, ``CUBESETCOUNT`` and
  ``CUBERANKEDMEMBER`` — and cube formulas that name a member without its key:
  ``[dimension].[Model].[Product Gamma]`` instead of
  ``[dimension].[Model].&[Product Gamma]``. Excel shows ``#N/A`` in the cell.
- **CUBEVALUE with a field item** — for example
  ``=CUBEVALUE("conn","[Measures].[Sales Amount]","[dimension].[Region].&[North]")``
  — and a PivotTable turned into formulas with **OLAP Tools** → **Convert to
  Formulas**. Excel shows ``#N/A`` in the cells with values. ``CUBEMEMBER``
  with a member key and ``CUBEVALUE`` with a measure alone work. Keep such
  figures in a PivotTable.
- **Calculated measures, calculated members and named sets** created in Excel
  (**PivotTable Analyze** → **OLAP Tools**). Define calculated fields in the
  cube instead, see :ref:`calculated_fields`.
- **MDX written by hand or sent by another client** with functions such as
  ``Except``, ``Order``, ``Descendants`` or a range of members ``{a:b}``, or
  with ``DrilldownLevel`` applied to an item named by its key —
  ``DrilldownLevel({[dimension].[Dates].[Year].&[2024]})``. Excel expands a
  single item with ``DrilldownMember``, which is supported.
  Spaces between the parts of a request and the case of keywords
  (``select``, ``on columns``, ``from``) do not matter.

------------------------------------------------------------

.. _excel_expand_collapse:

Expanding and collapsing fields
-------------------------------

Nested Pivot Table fields can be expanded and collapsed the same way as with
SSAS — per item with the **+** / **−** buttons, or for the whole field at once:
right-click an item and choose **Expand/Collapse** → **Collapse Entire Field**
or **Expand Entire Field**.

All combinations are supported, both for separate nested fields and for levels
of a multi-level hierarchy: collapsing an entire field, expanding an entire
field or hierarchy level (all items at once), expanding a single item of a
collapsed field back (only that item shows the nested field), and collapsing
single items of an expanded field. A collapsed field costs nothing on the
database side — its table is not scanned or joined at all until the field is
expanded again.

With three or more nested fields — for example ``Region``, ``Store`` and
``Model`` — items can be expanded and collapsed on several levels at once, in
any combination: collapse one region while every store is expanded, expand a
single region together with all its stores, collapse one store inside the
only expanded region. A nested field is shown only under items that are
shown themselves: collapsing the region ``North`` hides its stores together
with the models of a store expanded inside it, and the row of ``North`` shows
the total of the region.

The **Expand/Collapse** → **Expand To "<level name>"** command is supported as
well: a single item of a multi-level hierarchy can be expanded several levels
deep in one click — for example, a year straight down to days.

------------------------------------------------------------

.. _excel_values_field:

Placing the Σ Values field
--------------------------

With two or more measures in **Values**, Excel adds the **Σ Values** field to
the field list; it sets where the measure names appear. The field can stand
in **Columns** or in **Rows**, in any place among the other fields of that
area — first, last or between two fields. With ``Region``, **Σ Values** and
``Store`` in **Rows**, each region shows its measures, and each measure its
stores:

.. code-block:: text

   East
     Sales Quantity
       East Mall         18 785
       East Plaza        19 079
     Sales Amount
       East Mall        280 753.50
       East Plaza       290 232.00

Subtotals, a field on the other axis, expanding an item of a hierarchy, and
expanding and collapsing the fields below **Σ Values** work as usual.

------------------------------------------------------------

.. _excel_show_values_as:

Show Values As (additional calculations)
----------------------------------------

The **Show Values As** calculations of a value field — **% of Grand Total**,
**% of Column Total**, **% of Parent Row Total**, **Running Total In**,
**Rank Largest to Smallest**, **Difference From** and the rest — are
computed by Excel itself from the numbers already in the pivot. Nothing has
to be added to the cube for them, and the server sees at most a repeated
query of the same layout.

To show a measure both as a number and as a percentage, drag the same
measure into **Values** a second time: Excel names the copy ``Sales
Quantity2``, and **Show Values As** is set on the copy. The server answers
such a layout the way Analysis Services does — the measure comes back twice
in the result, so both columns fill in.

.. note::

   **Difference From** / **% Difference From** with the base item
   *(previous)* or *(next)* compare with the neighbouring item on the axis,
   not with the same period of the previous calendar year: if a year is
   missing from the data or filtered out, "previous" is the previous visible
   year. A calendar year-over-year comparison is a measure of its own in the
   cube — the sample cubes define ``Sales last year Quantity`` this way, the
   same measure with ``--offset`` (see :ref:`smart_measures` and
   :doc:`clickhouse_sample`).

------------------------------------------------------------

Troubleshooting connection issues
-----------------------------------

Common connection problems and their solutions are collected in the FAQ —
see :ref:`faq_excel`: Excel cannot connect, authentication errors, a password
prompt with single sign-on configured, an empty Pivot Table, "too many data
cells". To collect logs for a problem report, see :ref:`enable_logging`.
