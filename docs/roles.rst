.. _cube_user_roles:

User roles
==========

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
-----------------------------------------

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
--------------------------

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
----------------------------------------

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
---------------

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
--------------------------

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
