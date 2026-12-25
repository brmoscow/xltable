.. _authentication:

Authentication
==============

XLTable supports two authorization modes: local authentication
defined in ``settings.json`` and integration with Active Directory(LDAP).

Local authorization
-------------------

At the basic level, authorization is configured directly
in the ``settings.json`` file.

Administrators can define:

- Users and passwords
- User groups
- Mapping of users to groups

This mode is suitable for:

- test environments
- small installations
- isolated deployments without domain infrastructure

Example structure:

.. code-block:: json

   "USERS": {"user1": "pass1", "user2": "pass2"},
   "USER_GROUPS": {"user1": ["olap_users", "olap_admins"], "user2": ["olap_users"]},
   "ADMIN_GROUPS": ["olap_admins"],

Active Directory integration
----------------------------

XLTable supports authentication and authorization
using Microsoft Active Directory.

.. important::

   **Serve XLTable over HTTPS whenever Active Directory is used.** Install
   a valid TLS certificate on the server (on Windows Server this is the
   IIS site binding; on Linux, the Apache front set up by the installer —
   or nginx on installations made before 2.1.1) and have clients connect
   by ``https://``. Two things travel
   over the client connection that must not cross the network in the
   clear:

   - the **domain login and password** on the password sign-in path — sent
     as HTTP Basic (base64, effectively plaintext);
   - the **session token** issued after sign-in (including after Kerberos
     single sign-on) — a bearer credential; anyone who captures it from an
     unencrypted connection can reuse the session.

   Over plain HTTP both are exposed, so an AD deployment without HTTPS
   leaks domain credentials and is open to session hijacking. The
   certificate should be trusted by client workstations (an internal CA
   or AD Certificate Services covers this for domain-joined machines).

   To make this hard to get wrong, the Linux server **refuses AD
   authentication over plain HTTP by default** — see :confval:`REQUIRE_HTTPS`
   (the front's ``X-Forwarded-Proto`` header satisfies it).
   Under Windows Server (IIS) the transport is governed by the IIS site
   binding as before and this enforcement does not apply.

Active Directory integration allows you to:

- Authenticate users automatically (single sign-on, no password prompt)
- Map AD users and groups to XLTable roles
- Centralize access management

Single sign-on is available on both server platforms:

- **Windows Server (IIS)** — IIS performs Windows integrated
  authentication and passes the user on to XLTable; no extra
  configuration beyond the ``CREDENTIAL_ACTIVE_DIRECTORY`` section.
- **Linux** — an authenticating front (Apache ``mod_auth_gssapi`` or a
  Kerberos-capable load balancer) validates the ticket and passes the user
  name to XLTable; see `Single sign-on on Linux: an authenticating front`_
  below.

.. figure:: _static/xltable_ad_groups.svg
   :width: 100%
   :alt: Block diagram of Active Directory sign-in and AD-group authorization in XLTable

   How XLTable works with AD: the front authenticates the user (Kerberos
   ticket or a domain password checked against the KDC) and passes only the
   verified user name; XLTable reads the user's groups from the domain with
   the service account, and the groups decide everything else —
   ``access_groups`` admit to the server, ``ADMIN_GROUPS`` to the admin
   console, and :ref:`cube roles <cube_user_roles>` select the visible
   fields and the row-level filters added to every SQL query.

To enable Active Directory authentication, configure the corresponding
section in the ``settings.json`` file.

This section defines connection parameters to the domain controller, account for looking up user information, group mapping rules and other LDAP parameters.

Example structure:

.. code-block:: json

    "CREDENTIAL_ACTIVE_DIRECTORY": {
        "server_address": "dc.company.org",
        "domain_full": "company.org",
        "username": "service_olap",
        "password": "...",
        "access_groups": ["olap_users_all", "olap_users_sales", "olap_users_accounting"],
        "use_ssl": true
    }

``use_ssl`` makes XLTable talk to the domain controller over LDAPS (port
636). All keys of the section — including nested groups and the
validation of the controller's certificate — are described under
:confval:`CREDENTIAL_ACTIVE_DIRECTORY`.

With this section configured, users may also sign in with their domain
login and password (HTTP Basic): the password is verified against the
domain controller by an LDAP bind, and groups are read from AD. This
covers computers outside the domain, connections by IP address, and
scripted clients; put the server behind HTTPS when passwords travel over
the network. Enable ``use_ssl`` (or an ``ldaps://`` ``server_address``)
so the bind to the domain controller itself uses LDAPS on port 636
rather than cleartext LDAP on 389 — otherwise the user's password
reaches the DC unencrypted. Repeated failed sign-ins for the same name
are throttled server-side so a wrong password cannot lock the domain
account.

.. _linux_sso:

Single sign-on on Linux: an authenticating front
------------------------------------------------

On Linux the Kerberos handshake is performed by an **authenticating front**
in front of XLTable — the same division of labour as with IIS on Windows.
The front validates the user's Kerberos ticket (and, optionally, a domain
login and password) and passes the resulting user name to XLTable in a
request header; XLTable itself never sees domain credentials. Two fronts
are supported:

- **Apache httpd with** ``mod_auth_gssapi`` — the reference configuration
  below;
- **a Kerberos-capable load balancer** you already operate (F5 BIG-IP,
  Citrix ADC/NetScaler): terminate Kerberos there and forward the user name
  in the same header.

XLTable trusts the header **only** when the request comes from an address
listed in :confval:`TRUSTED_PROXY` (loopback by default), so a client can
never forge it; XLTable should then listen on ``127.0.0.1`` only.

Preparation in your domain (a domain administrator, 30–60 minutes):

1. **DNS name.** Create an internal A-record for the XLTable server, e.g.
   ``olap.company.local`` → the Linux server's IP. Users connect by this
   name — Kerberos does not work for connections by IP address. Use the
   same full name in every step below: in the SPN, in the keytab, in the
   TLS certificate, in ``--server-name`` and in the address users type in
   Excel. A certificate issued for another name makes Excel refuse the
   connection; a keytab issued for another name makes every sign-in fail.

2. **Service account.** A regular AD user, e.g. ``svc-xltable``, with a
   non-expiring password; no administrative rights, not used for anything
   else. Turn on **This account supports Kerberos AES 256 bit encryption**
   in the account's properties (*Account* tab), or run
   ``Set-ADUser svc-xltable -KerberosEncryptionType AES256``: the keytab of
   step 4 holds an AES-256 key, and the domain controller must issue
   tickets of the same type.

3. **SPN.**

   .. code-block:: bat

      setspn -S HTTP/olap.company.local svc-xltable

4. **Keytab.**

   .. code-block:: bat

      ktpass -princ HTTP/olap.company.local@COMPANY.LOCAL ^
             -mapuser COMPANY\svc-xltable -crypto AES256-SHA1 ^
             -ptype KRB5_NT_PRINCIPAL -pass * -out xltable.keytab

   ``ktpass`` resets the account's password to the one given, and each
   re-issue invalidates the previous keytab. Copy the file to the Linux
   server over a secure channel — it is equivalent to the account's
   password — and give it to the **front**, not to XLTable.

5. **Apache front.** Run the Ubuntu installer in the ``ad`` mode
   (:ref:`install_ubuntu`):

   .. code-block:: bash

      bash install_xltable.sh --auth ad --server-name olap.company.local \
           --keytab /root/xltable.keytab \
           --cert /etc/ssl/olap.crt --key /etc/ssl/olap.key

   The Kerberos realm — the Active Directory domain in upper case — is
   derived from the server name (``olap.company.local`` →
   ``COMPANY.LOCAL``). Pass ``--realm COMPANY.LOCAL`` when it differs, and
   always when the server name has no domain part: the installer stops
   before the first step if it cannot tell the realm. The realm goes to
   ``/etc/krb5.conf``, which the installer creates only when the server
   has none; an existing file is left as it is, and the final summary
   prints the realm in effect (``default_realm``). If the server does not
   use the DNS of the domain, name the domain controller in that file and
   make sure its name resolves on the server:

   .. code-block:: ini

      [libdefaults]
          default_realm = COMPANY.LOCAL

      [realms]
          COMPANY.LOCAL = {
              kdc = dc1.company.local
          }

   The installer checks the certificate, the keytab and the realm before it
   changes anything (:ref:`install_checks`). To replace the keytab or the
   certificate later, run
   ``bash install_xltable.sh --front-only --keytab <file>`` (or ``--cert``
   / ``--key``).

   It installs ``libapache2-mod-auth-gssapi``, moves the keytab to
   ``/etc/apache2/xltable.keytab`` (readable by Apache only), creates
   ``/etc/krb5.conf`` when the server has none and generates the virtual
   host below plus a ``<LocationMatch>`` block that lets the OAuth 2.1
   paths of MCP clients (``/mcp``, ``/oauth/authorize``, ``/oauth/continue``,
   ``/oauth/token``, ``/oauth/register``, ``/oauth/revoke``,
   ``/.well-known``) reach XLTable without Kerberos — the application
   validates the Bearer token itself — while ``/oauth/sso``, the silent
   single sign-on probe of the sign-in page, keeps Kerberos only
   (``GssapiBasicAuth Off``; see :ref:`mcp_oauth`). The complete virtual
   host the installer generates — including those two blocks — is the
   template ``templates/olap-apache.conf.tmpl`` in ``install_ubuntu.zip``;
   if you configure Apache yourself, start from it. The authentication part
   of it, for reference:

   .. code-block:: apache

      <VirtualHost *:443>
          ServerName olap.company.local
          SSLEngine on
          SSLCertificateFile    /etc/xltable/olap.crt
          SSLCertificateKeyFile /etc/xltable/olap.key

          <Location />
              AuthType GSSAPI
              AuthName "XLTable"
              GssapiCredStore keytab:/etc/apache2/xltable.keytab
              GssapiAllowedMech krb5
              GssapiLocalName On
              GssapiBasicAuth On
              Require valid-user
              # XLTable must see only the identity, never the credentials
              RequestHeader unset Authorization
              RequestHeader unset X-Remote-User
              RequestHeader set   X-Remote-User "%{REMOTE_USER}s"
              RequestHeader set   X-Forwarded-Proto https
          </Location>

          ProxyPreserveHost On
          ProxyPass        / balancer://xltable/
          ProxyPassReverse / balancer://xltable/
          <Proxy balancer://xltable>
              BalancerMember http://127.0.0.1:5000 timeout=300
              BalancerMember http://127.0.0.1:5001 timeout=300
          </Proxy>
      </VirtualHost>

   ``GssapiBasicAuth On`` also accepts a domain login and password (HTTP
   Basic, checked against the KDC) for machines outside the domain and for
   scripted clients — so XLTable performs no authentication of its own in
   this deployment, and local ``USERS`` are not available (as with IIS).

6. **XLTable settings.** The installer writes

   .. code-block:: json

      "TRUSTED_PROXY": {"header": "X-Remote-User", "addresses": ["127.0.0.1", "::1"]},
      "BIND_HOST": "127.0.0.1"

   (with your own load balancer instead of the local Apache, put its
   address in ``TRUSTED_PROXY`` and leave :confval:`BIND_HOST` unset).
   Add the usual :confval:`CREDENTIAL_ACTIVE_DIRECTORY` — here it serves
   only the group lookup (the service account's own credentials and
   ``access_groups``); user passwords still never reach XLTable. The front
   handles TLS, so the
   :confval:`REQUIRE_HTTPS` guard is satisfied by its
   ``X-Forwarded-Proto`` header.

7. **Network.** The XLTable server reaches the domain controllers on port
   88 (Kerberos, used by the front) and 389/636 (LDAP/LDAPS, group lookup);
   workstations reach the front on 443.

Notes and limitations:

- Only Kerberos is supported. The legacy NTLM protocol is deliberately
  rejected (Microsoft has deprecated it); a client that cannot obtain a
  Kerberos ticket — a machine outside the domain, a connection by IP — signs
  in with a domain login and password through the front instead.
- Login and password are checked by the front against the Kerberos KDC, so
  the name is typed **without the domain prefix**: ``user1`` or
  ``user1@COMPANY.LOCAL``. The Windows form ``COMPANY\user1`` is not a
  Kerberos principal and is rejected with "access denied" (unlike IIS,
  which accepts it).
- Workstations need no configuration: a domain-joined machine with the
  clock in sync (a domain default) works out of the box. Excel connects
  to ``https://olap.company.local/`` with "Use Windows authentication".
- Browsers are stricter about silent sign-in to the admin console: add the
  server name to the "Local intranet" zone (Internet Explorer/Edge
  policies), and for Chrome set the ``AuthServerAllowlist`` policy to the
  server name (registry key ``HKLM\SOFTWARE\Policies\Google\Chrome``).
  Without it the browser shows a sign-in dialog — the domain login and
  password work there too.
- Diagnostics on the server: ``/var/log/apache2/olap_error.log`` shows the
  exact GSSAPI error when a ticket is rejected; ``klist -k
  /etc/apache2/xltable.keytab`` (package ``krb5-user``) lists the
  principals in the keytab — ``HTTP/<server name>`` must be among them.

When sign-in fails
^^^^^^^^^^^^^^^^^^

Excel reports every failure the same way — "access denied" or a general
connection error. The reason is on the server: in the log of the front,
``/var/log/apache2/olap_error.log``, when the front rejects the user, and
in the ``log`` folder of XLTable when the front has let the user through.

.. list-table::
   :header-rows: 1
   :widths: 40 30 30

   * - Message
     - Cause
     - What to do
   * - ``Cannot find KDC for realm "..."``
     - The realm is misspelled, or the server does not find the domain
       controller in DNS.
     - Check ``default_realm`` in ``/etc/krb5.conf``; name the controller
       in ``[realms]`` (step 5); restart Apache.
   * - ``Cannot contact any KDC for realm "..."``
     - The controller's name does not resolve on the server, or port 88 is
       closed.
     - Fix name resolution (DNS or ``/etc/hosts``) and the firewall.
   * - ``Request ticket server HTTP/...@... kvno N not found in keytab;
       keytab is likely out of date``
     - The password of the service account was changed after the keytab
       was issued (every ``ktpass`` run changes it).
     - Issue the keytab again (step 4) and install it with
       ``--front-only --keytab``.
   * - ``Request ticket server HTTP/...@... not found in keytab``
     - The keytab is issued for another name than the one the clients
       connect by.
     - Issue the keytab and the SPN for that name, or connect by the name
       in the keytab.
   * - ``... found in keytab but not with enctype rc4-hmac``
     - The domain controller issues RC4 tickets for the service account,
       the keytab holds an AES key.
     - Turn on AES-256 for the service account (step 2); users sign out
       and in again (or run ``klist purge``).
   * - ``... found in keytab but cannot decrypt ticket``
     - The key in the keytab is not the key of the service account.
     - Issue the keytab again with the ``ktpass`` command of step 4: it
       sets the account's password and the key together.
   * - ``An unsupported mechanism was requested``
     - The client sent NTLM instead of a Kerberos ticket: a browser that
       is not set up for silent sign-in, a connection by a name without
       an SPN or by IP address.
     - Set up the browser (see above) or sign in with the domain login
       and password.
   * - ``Client '...' not found in Kerberos database``
     - The login is not a domain user — for example a local user of
       ``USERS``, which are not available in this mode.
     - Sign in with a domain account.
   * - The access log of the front (``olap_access.log``) shows the user
       name, the answer is 401, and the XLTable log has no line about
       this user
     - ``settings.json`` has no :confval:`TRUSTED_PROXY` with ``header``
       — the keys of step 6 were removed or the file was replaced.
     - Add the two keys of step 6 or run the installer with
       ``--front-only --auth ad``.
   * - The XLTable log says ``AD user '...' has no access group``
     - The user is in none of the ``access_groups``.
     - Add the user to one of the groups in Active Directory, or the
       group to ``access_groups``.
