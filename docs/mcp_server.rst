MCP server: administration
==========================

How the built-in :doc:`MCP server <mcp>` works in the server edition:
authorization of the users, service accounts, OAuth 2.1, logs and cache.

.. _mcp_server_edition:

Server edition
--------------

In the server edition the ``/mcp`` endpoint requires authentication: either
**OAuth 2.1** (the client signs the user in through the built-in
authorization server and sends a Bearer token — see `OAuth 2.1 for MCP
clients`_ below) or **HTTP Basic** with a user from ``USERS`` or a domain
login and password — the same accounts, session cache and
``AUTH_CACHE_TIMEOUT`` as the Excel (XMLA) endpoint. A request without valid
credentials is answered with ``401 Unauthorized`` and both challenges in
``WWW-Authenticate`` (``Bearer`` with the resource metadata URL first,
``Basic`` second).

Everything else is enforced by the engine, exactly as on the Excel path:

- **Row-level security.** Cube security roles are applied by user name and
  groups: the assistant sees the same cubes, fields and rows the user sees
  in Excel — nothing more.
- **Licensing.** MCP availability is a license feature flag; named seats are
  counted per user, whatever interface the user comes through — the MCP
  connection occupies the same seat as the user's Excel connection (one name
  = one seat). See :ref:`mcp_licensing`.
- **Cube catalogs.** Both cube sources work: the watched folder
  (``CUBE_SOURCE=folder``) and the ``olap_definition`` table
  (``CUBE_SOURCE=database``). With the database source the tools gain the
  optional ``database`` argument and the ``list_databases`` tool (see
  :ref:`mcp_tools`).

.. warning::

   Basic authentication sends the password with every request. Never expose
   ``/mcp`` over the network by plain HTTP — publish it through an HTTPS
   reverse proxy (IIS or nginx), the same pattern used for the XMLA
   endpoint (see :doc:`install`). Plain HTTP is acceptable only on
   ``127.0.0.1``.

Connecting to a server:

- **Claude Desktop** — install the same ``.mcpb`` extension and fill in the
  optional fields: **Server URL** (``https://your-server/mcp``), **Server
  user** and **Server password**. Claude Desktop stores the password in the
  OS keychain and hands it to the bridge through an environment variable —
  it is kept out of both the config file and the process command line.
- **stdio clients** — ``XLTable.exe --mcp-bridge --url https://your-server/mcp
  --user <name> --password <password>``; the password can also be supplied
  via the ``XLTABLE_MCP_PASSWORD`` environment variable instead of the
  command line.
- **Claude Code** — the same one-line registration as in :ref:`mcp_clients`,
  with the server URL and a Basic header::

     claude mcp add --transport http xltable https://your-server/mcp --header "Authorization: Basic <base64 of user:password>"

- **Copilot in VS Code and other JSON-config clients** — the same config
  as in :ref:`mcp_clients`, with the server URL and a ``headers`` block (the
  root key is ``servers`` in VS Code, ``mcpServers`` elsewhere):

  .. code-block:: json

     {
       "servers": {
         "xltable": {
           "type": "http",
           "url": "https://your-server/mcp",
           "headers": { "Authorization": "Basic <base64 of user:password>" }
         }
       }
     }

- **HTTP clients** (server platforms, MCP Inspector, …) — send a standard
  ``Authorization: Basic`` header with each request to
  ``https://your-server/mcp``. The ``<base64 of user:password>`` value
  above is the standard Basic scheme: ``echo -n 'user:password' | base64``
  on Linux/macOS, or in PowerShell
  ``[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes('user:password'))``.
- **Platforms whose authorization field only accepts Bearer tokens**
  (e.g. Yandex AI Studio) — pass the same credentials packed as a token:
  ``Authorization: Bearer <base64 of user:password>``. This is the same
  account checked by the same code — only the header format differs.

The same cubes are also available over plain HTTP without an MCP client —
see :doc:`api`.

.. _mcp_effective_user:

One service account, many users: ``X-Effective-User``
~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~

Server-side agent platforms (LibreChat, Numira and similar) usually keep
**one MCP configuration per workspace**: every user of the chat reaches
XLTable with the same credentials, so cube roles and row-level security
would apply to that one account, not to the person asking. Since 2.1.3
XLTable supports the pattern Analysis Services calls ``EffectiveUserName``:
the platform connects with a **service account** and names the actual user
in the ``X-Effective-User`` header of every request. XLTable then applies
the roles, access filters and pivot context of that user, and the user —
not the service account — occupies the named seat.

Setup:

1. Create the service account: a user in :confval:`USERS` (no groups
   needed) or a domain account.
2. Allow it to impersonate: list its name in
   :confval:`IMPERSONATION_USERS`::

      "IMPERSONATION_USERS": ["svc_chat"]

3. In the platform, authenticate the MCP server with the service account's
   login and password (Basic or the packed Bearer form) and add the header
   with the platform's user placeholder. LibreChat::

      headers:
        X-Effective-User: "{{LIBRECHAT_USER_USERNAME}}"

   Numira supports the same header. Yandex AI Studio has no per-user
   placeholders (one static Bearer per workspace), so per-user access is
   not available there.

The effective user is a regular XLTable user: a name from :confval:`USERS`
(groups from :confval:`USER_GROUPS`) or a domain user, whose groups are
read from Active Directory with the server's service credentials
(:confval:`CREDENTIAL_ACTIVE_DIRECTORY`) and checked against
``access_groups`` — no password is involved, the trust comes from the
service account. ``DOMAIN\user`` and ``user@domain`` are accepted.

The header is strict by design. A request that carries it from an account
**not** listed in :confval:`IMPERSONATION_USERS` is rejected with ``403``
rather than silently served as the service account — otherwise a
misconfigured platform would quietly show every user the service
account's data. An empty header (an unresolved placeholder), an unknown
user or a user without access are ``403`` as well. Without the header the
service account works as itself. An OAuth access token never grants the
right, even when it belongs to a listed service account: a token is held by
a third-party application that was approved to access cubes *as that
account*, not as everyone — so platforms that sign each user in through
OAuth (:ref:`mcp_oauth`) do not need the header at all, the token already
carries the person.

The header applies to ``/mcp`` and to the :doc:`REST API <api>` data
endpoints; it is not read on the Excel (XMLA) path. The free desktop
edition has a single anonymous user and no accounts, so the header is
ignored there.

.. _mcp_oauth:

OAuth 2.1 for MCP clients
-------------------------

Since 2.1.1 the server edition is its own OAuth 2.1 authorization server, so
an AI application that speaks standard MCP authorization (FastMCP-based
clients, Claude, Cursor and other hosts that support "connect with sign-in")
needs no stored password at all: the user signs in once in the browser, the
application receives a token and refreshes it silently.

**What the application sees** is plain OAuth 2.1 as required by the MCP
specification: protected-resource metadata at
``/.well-known/oauth-protected-resource/mcp``, authorization-server metadata
at ``/.well-known/oauth-authorization-server``, dynamic client registration
(``/oauth/register``), the authorization-code grant with PKCE (S256 only) at
``/oauth/authorize`` and ``/oauth/token``, refresh tokens with rotation, and
``/oauth/revoke``. Access tokens live one hour, refresh tokens 30 days
(:confval:`OAUTH`); every request to ``/mcp`` carries
``Authorization: Bearer <access token>``. Tokens are bound to this server
(RFC 8707 ``resource``) and stored only as hashes. The ``resource`` an
application sends may be the advertised ``https://<server>/mcp`` or just the
server's base URL ``https://<server>`` (its OAuth issuer — some clients send
that); both are bound to the ``/mcp`` endpoint, any other host or path is
rejected.

**What the user sees.** The application opens ``/oauth/authorize`` in the
browser — the XLTable sign-in page:

- behind an authenticating front — IIS with Windows Authentication, or the
  Apache front in the ``--auth ad`` mode (:ref:`linux_sso`) — the page
  signs the user in silently by Kerberos: a domain user on a domain-joined
  machine lands straight on the consent screen (Chrome/Edge need the
  ``AuthServerAllowlist`` policy, as for the admin console). There is no
  password form in this mode: all domain passwords are checked by the front,
  never by XLTable, so **signing in to MCP requires a domain-joined
  computer** — on any other machine the page says so. No browser sign-in
  dialogs and no NTLM are involved. Excel is not affected by this rule: it
  can still connect from outside the domain with a domain login and
  password;
- without such a front (``--auth app``, no domain) the page asks for a login
  and password: a user from ``USERS`` or, with
  :confval:`CREDENTIAL_ACTIVE_DIRECTORY`, a domain account checked by LDAP.

Then a one-click consent screen names the application; the answer is
remembered for 90 days per user and application. Access rights and cube
roles are the user's own (groups from AD or ``USER_GROUPS``), re-checked at
least every :confval:`AUTH_CACHE_TIMEOUT` — removing a user from the access
group cuts the token off within that time; an administrator can revoke
tokens immediately on the **Sign-ins** page of the admin console (it lists
the tokens of AI applications and of the web application alike).

**Fronts.** The OAuth paths must reach the application without the front's
own authentication — MCP clients even probe ``/oauth/authorize`` without
credentials before opening the browser, so a ``401`` from the front breaks
them. The Ubuntu installer configures this itself (re-run
``install_xltable.sh --front-only`` on an existing Apache front), and the
``web.config`` shipped with the Windows distribution opens ``/mcp``,
``/oauth/authorize``, ``/oauth/continue``, ``/oauth/token``,
``/oauth/register``, ``/oauth/revoke``, ``/.well-known`` and — for the
styles and logo of the sign-in pages — ``/static`` and ``/favicon.ico`` for
anonymous access. The one OAuth path that stays under Kerberos / Windows
Authentication is ``/oauth/sso``, which the sign-in page probes silently
(Kerberos only, no Basic — so a browser without a ticket gets a plain
``401`` and no dialog). See :ref:`install_windows` and :ref:`linux_sso`.
The legacy nginx front needs no change.

.. warning::

   OAuth 2.1 requires HTTPS: the token endpoints refuse plain ``http://``
   (except from ``localhost``), and client registration accepts only
   ``https://`` redirect URIs (or ``http://localhost``).
   ``"allow_insecure_http": true`` in :confval:`OAUTH` lifts both for a
   pilot — the endpoints are served over plain HTTP and an application on a
   plain-HTTP address in the LAN (for example LibreChat at
   ``http://chat.company.local``) can register its callback — the sign-in
   password and the tokens then travel in the clear. With Active Directory
   configured :confval:`REQUIRE_HTTPS` applies (it is on by default) and the
   flag is ignored unless ``REQUIRE_HTTPS`` is explicitly ``false``.

Checklist for an integrator (e.g. a web application on FastMCP):

1. Point the client at ``https://your-server/mcp`` — nothing else to
   configure; discovery, registration and PKCE are standard.
2. The client registers with its own ``redirect_uri`` (``https://…`` or
   ``http://localhost…``); a confidential client may request
   ``token_endpoint_auth_method: client_secret_post``.
3. One application user = one XLTable (domain) user: the token carries the
   person who signed in, and the data is filtered by that person's roles.
4. Handle ``401`` with ``WWW-Authenticate: Bearer error="invalid_token"`` by
   refreshing or re-signing in; the old ``Basic`` and packed-Bearer methods
   keep working for scripts.
5. The same access token is accepted by the :doc:`REST API <api>` data
   endpoints (``/api/cubes``, ``/api/query``) — a web application can sign
   the user in once and use both.

.. _mcp_logging:

Logging and cache
-----------------

For an administrator the MCP path behaves exactly like the Excel (XMLA)
path — same debug output, same log artifacts, same caches:

- **Console.** With :confval:`WRITE_LOG` enabled, every ``query_cube`` call
  prints the familiar debug blocks to the server console: ``REQUEST``
  (catalog and cube), ``PIVOT SPEC`` (the pivot specification sent by the
  assistant — the MCP counterpart of the ``MDX`` block), ``CONTEXT``,
  ``SQL`` and ``RESULT``.
- **Log files.** With :confval:`WRITE_LOG` enabled, each MCP request leaves
  the same artifacts in the ``log`` folder as an XMLA request: a
  request/response pair named
  ``<timestamp>_req_<user>_<id>.txt`` / ``..._res_<user>_<id>.txt`` (the
  body is the JSON-RPC message instead of XML) plus the generated SQL and
  the Jinja context dump. A failed SQL query writes an ``error_sql`` dump
  regardless of ``WRITE_LOG``, as on the Excel path. MCP request/response
  dumps are also written when :confval:`DUMP_XMLA` is enabled, so protocol
  dumps cover both paths.
- **Shared SQL cache.** MCP queries go through the same SQL result cache as
  Excel, keyed by the generated SQL text — a slice computed for the
  assistant opens instantly in Excel and vice versa (for example, the query
  that fills an Excel filter drop-down and a ``query_cube`` call for the
  same dimension level share one cache entry).
- **Metadata cache.** Cube definitions are cached with the same
  :confval:`METADATA_CACHE_TTL` policy as on the Excel path; with the
  watched-folder cube source the cache is bypassed, so an edited ``.sql``
  cube is visible to the assistant immediately (hot reload).
