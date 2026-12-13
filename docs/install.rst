
Installation
============

This section describes how to install XLTable, obtain a license and
configure system access. Connections to analytical databases are
described on the :doc:`databases` page.

XLTable can be deployed on Linux, Windows 10 / 11 or Windows Server
and supports integration with Active Directory and multiple databases.

------------------------------------------------------------

.. _install_ubuntu:

Linux
-----

XLTable can be installed on modern Linux distributions.
Ubuntu 22.04+ is recommended for production environments.

Prerequisites
^^^^^^^^^^^^^

- Ubuntu 22.04+ server with ``sudo`` access
- Network access to analytical databases
- Open ports 80 or 443 for Excel clients
- XLTable distribution zip placed in ``/usr/olap/`` (e.g. ``xltable-2.1.0-ubuntu.zip``)

Prepare system
^^^^^^^^^^^^^^

Create working directory:

.. code-block:: bash

   sudo mkdir /usr/olap
   sudo chmod a+rwx /usr/olap

Install XLTable
^^^^^^^^^^^^^^^

Copy the XLTable distribution zip and the installer to the server:

.. code-block:: bash

   scp xltable-*-ubuntu.zip install_ubuntu.zip user@server:/usr/olap/

Unpack the installer scripts and run the install script (a clean Ubuntu image
has no ``unzip`` — install it first):

.. code-block:: bash

   cd /usr/olap
   sudo apt-get update && sudo apt-get install -y unzip
   unzip -o install_ubuntu.zip
   bash install_xltable.sh

The script will:

- On a fresh install, print the :doc:`End User License Agreement <license>`
  (``EULA.txt`` from the distribution) and ask for acceptance; pass
  ``--accept-eula`` to accept it without the prompt (unattended installs).
  A re-run over an existing installation and ``update_xltable.sh`` do not
  ask again
- Install ``supervisor``, ``unzip``, ``ca-certificates`` and ``apache2``
- Extract xltable to ``/usr/olap/xltable/``
- Create ``/usr/olap/xltable/setting/settings.json`` from the example (if missing)
- Configure supervisor to autostart several xltable worker processes
  (one per CPU core, up to 4 by default). The workers run as the user who
  ran the script, or as a dedicated system user with ``--service-user``
  (see below); their environment points ``SSL_CERT_FILE`` and
  ``REQUESTS_CA_BUNDLE`` to ``/etc/ssl/certs/ca-certificates.crt``, so a
  CA added to the system store with ``update-ca-certificates`` (a managed
  ClickHouse in a cloud, a corporate CA) is trusted — see :ref:`db_ca_cert`
- Configure an Apache front on ports 80 and 443: TLS termination and a
  load balancer across the worker processes (``127.0.0.1:5000``,
  ``5001``, ...). Without ``--cert``/``--key`` a self-signed certificate
  is generated in ``/etc/xltable/`` — Excel and browsers warn until it is
  trusted, so for production pass a certificate issued for the server
  name.

.. note::

   Several worker processes are what lets heavy reports from many concurrent
   users be built in parallel: one process builds results on one CPU core,
   so the instance count is effectively the number of large reports the
   server can render at the same time. All instances share the
   same cache and ``settings.json``. By default the installer starts one
   instance per CPU core, but no more than the memory in gigabytes and no
   more than 16; throughput grows with the instance count. To change the
   count (up to 64), re-run the installer with the desired number — the
   existing configuration and settings are kept:

   .. code-block:: bash

      XLTABLE_INSTANCES=6 bash install_xltable.sh

   The Apache front serves up to 800 requests at the same time (400 with a
   single instance) and gives each request to the least busy instance.
   For more simultaneous clients raise the number with
   ``XLTABLE_FRONT_WORKERS`` — a later re-run keeps the raised value:

   .. code-block:: bash

      XLTABLE_FRONT_WORKERS=1200 bash install_xltable.sh --front-only

Installer modes
^^^^^^^^^^^^^^^

The same script covers every Linux deployment; the mode is chosen by its
options (``bash install_xltable.sh --help`` lists them all). Re-running the
script is safe: ``settings.json``, the service user and the instance count
are kept.

.. list-table::
   :header-rows: 1
   :widths: 30 70

   * - Command
     - Result
   * - ``bash install_xltable.sh``
     - XLTable authenticates users itself — ``USERS`` from ``settings.json``
       or a domain login and password (:confval:`CREDENTIAL_ACTIVE_DIRECTORY`).
       Port 80 keeps serving plain ``http://`` alongside 443; add
       ``--https-only`` to redirect it.
   * - ``bash install_xltable.sh --auth ad --server-name olap.company.local --keytab /root/xltable.keytab --cert ... --key ...``
     - Single sign-on with Active Directory: Apache (``mod_auth_gssapi``)
       validates the Kerberos ticket (or a domain password) and passes the
       user name to XLTable; the installer sets :confval:`TRUSTED_PROXY`
       and :confval:`BIND_HOST` in ``settings.json``. HTTPS only, local
       ``USERS`` are not available. Preparation in the domain (SPN,
       keytab) — :ref:`linux_sso`.
   * - ``bash install_xltable.sh --front none``
     - No Apache: your own load balancer talks to the workers on
       ``0.0.0.0:5000..``. With ``--auth ad`` the balancer must perform
       Kerberos itself and its address goes to ``--trusted-proxy``.
   * - ``bash install_xltable.sh --service-user olap``
     - Run the workers as a dedicated system user instead of the user who
       ran the script: ``olap`` is created without a login shell (home
       ``/usr/olap/xltable``) when missing, written to the supervisor
       config and given the application folder. Use it when the installing
       account is an administrator, or for a machine image whose installing
       user will not exist later. A re-run and ``update_xltable.sh`` keep
       that user; ``settings.json`` is then edited with ``sudo``.
   * - ``bash install_xltable.sh --front-only --timeout 600``
     - Reconfigure the front only (proxy timeout for long reports, a new
       certificate, a switch between ``--auth ad`` and ``--auth app``):
       packages, the distribution and supervisor are left untouched; the
       auth mode, server name and certificate not passed again are kept
       from the current vhost (``--https-only`` must be repeated).
   * - ``bash install_xltable.sh --migrate-from-nginx``
     - Replace the nginx front of an installation made before 2.1.1 by
       Apache (see below).
   * - ``bash install_xltable.sh --accept-eula``
     - Accept the :doc:`License Agreement <license>` without the
       interactive prompt — for scripted first installs.

.. _install_checks:

Checks before the installation
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Before it changes anything on the server, the installer checks what it was
given:

- ``settings.json`` of an existing installation is valid JSON;
- the certificate and the key (``--cert`` / ``--key``, or the pair the
  current front already uses) are PEM files, the key has no password and
  belongs to the certificate;
- in the ``--auth ad`` mode — the Kerberos realm is known.

On any of these the installer stops with a one-line message that names the
file and what to fix; nothing on the server has been changed yet, so correct
the input and run the same command again.

Other findings do not stop the installation — they are printed as warnings
at the start and repeated in the final summary:

- the certificate is not issued for the server name (``--server-name``) —
  Excel refuses such a connection, a browser shows a warning;
- in the ``--auth ad`` mode — the keytab has no entry for this server name
  in the Kerberos realm of the server; ``--realm`` differs from the realm
  of an existing ``/etc/krb5.conf``; the server name has no domain part
  (see :ref:`linux_sso`).

If Apache does not start, the installer prints the last lines of its
journal, of the common error log and of the site log
``/var/log/apache2/olap_error.log`` — the line that names the cause is
there — and what listens on ports 80 and 443. After
``--migrate-from-nginx``, ``bash install_xltable.sh --rollback`` returns
the nginx front while you fix the cause.

Migrating an installation from nginx
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Installations made with versions before 2.1.1 run behind nginx. They keep
working after ``update_xltable.sh`` — the update never touches the front —
so migrate only when you need the Apache front (single sign-on):

.. code-block:: bash

   cd /usr/olap
   unzip -o install_ubuntu.zip
   bash install_xltable.sh --migrate-from-nginx              # same authentication as before
   bash install_xltable.sh --migrate-from-nginx --auth ad --keytab ... --server-name ...

The nginx configuration and ``settings.json`` are backed up to
``/usr/olap/backup_front_<timestamp>/``, the certificate of an HTTPS nginx
front is reused, nginx is stopped and disabled but not removed. In the
default mode Apache serves plain ``http://`` on port 80 as well, so existing
Excel connections keep working. To return to nginx at any time:

.. code-block:: bash

   bash install_xltable.sh --rollback

Set up connections with database (configuration examples in the folder ``/usr/olap/xltable/setting``):

.. code-block:: bash

   nano /usr/olap/xltable/setting/settings.json

Example of a minimal settings.json:

.. code-block:: json

  {
    "SERVER_DB": "ClickHouse",
    "CREDENTIAL_DB": {
        "user": "..",
        "password": "..",
        "host": "..",
        "port": "8443",
        "secure": true,
        "verify": true,
        "query_timeout": 60
    },
    "WRITE_LOG": false,
    "MAX_CELLS": 100000,
    "OVERLOAD_GUARD": {
        "MAX_MEMORY_PERCENT": 90,
        "MAX_CPU_PERCENT": 95,
        "MIN_FREE_DISK_MB": 512
    },
    "CONVERT_FIELDS_TO_STRING": true,
    "USERS": {"user1": "pass1", "user2": "pass2"},
    "USER_GROUPS": {"user1": ["olap_users", "olap_admins"], "user2": ["olap_users"]},
    "ADMIN_GROUPS": ["olap_admins"]
  }

.. note::

   Changes to ``settings.json`` are picked up automatically within a few
   seconds of saving — no service restart is required (see
   :ref:`settings_schema`).


.. _linux_upgrade:

Upgrading version
^^^^^^^^^^^^^^^^^

Copy the new distribution zip and the installer scripts that come with it to
the server (remove or replace any previous zip first):

.. code-block:: bash

   scp xltable-*-ubuntu.zip install_ubuntu.zip user@server:/usr/olap/

Unpack the new scripts and run the update script:

.. code-block:: bash

   cd /usr/olap
   unzip -o install_ubuntu.zip
   bash update_xltable.sh

.. important::

   Always run the ``update_xltable.sh`` that comes with the new version.
   The script of version 2.1.7 and earlier replaces the whole application
   folder, the ``data/`` folder included.

The script will:

- Verify the zip integrity
- Back up ``settings.json``, the ``.lic`` license file, the local cubes
  folder (:confval:`CUBES_FOLDER`, default ``cubes/``) and the folders of
  saved web reports and dashboards (:confval:`REPORTS_FOLDER`,
  :confval:`DASHBOARDS_FOLDER`; from version 2.1.8) to
  ``/usr/olap/backup_<timestamp>/``
- Stop the service and replace the xltable installation; the ``data/``
  folder inside it (a DuckDB database file, Parquet or CSV files) stays in
  place with its owner and is not copied to the backup (from version 2.1.8)
- Restore the backed-up config, license files, local cubes, saved web
  reports and dashboards
- Set file ownership of the replaced files to the service user from the
  supervisor config
- Restart the service and show its status

The backup folder is kept after the update — remove it once you have
confirmed the new version works.

If the folder of saved web reports or dashboards is a symbolic link placed
inside the installation folder (outside ``data/``), the script stops before
changing anything and prints the real path of the folder: put that path into
``settings.json`` and run the update again.

.. _service_management:

Service Management
^^^^^^^^^^^^^^^^^^

.. list-table::
   :header-rows: 1
   :widths: 20 50

   * - Action
     - Command
   * - Start
     - ``sudo supervisorctl start 'olap:*'``
   * - Stop
     - ``sudo supervisorctl stop 'olap:*'``
   * - Restart
     - ``sudo supervisorctl restart 'olap:*'``
   * - Status
     - ``sudo supervisorctl status 'olap:*'``
   * - Logs
     - ``sudo tail -f /var/log/supervisor/olap*.log``

``olap:*`` addresses every worker process of the service; it also works on
installations that still run the old single-process configuration.

.. _native_module:

Large pivot tables: the native module
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

Every distribution includes a native module next to the server files:
``xlt_cells.so`` on Ubuntu, ``xlt_cells.pyd`` on Windows (XLTable Desktop and
Windows Server). It writes the largest parts of a response to Excel —
the text of cells and of row and column headers — and does not block the
worker process while it works, so the requests of other users are served
alongside a large pivot table. Nothing has to be installed or
configured: the module is loaded at start.

The module only writes text; what a pivot table shows and in what order is
decided by the server as before, and the response is byte for byte the same
with and without the module. If the module cannot be loaded or fails on a
request, the server writes that text itself — slower, with the same result.

At start every server process writes one line to the log that tells how it
builds responses:

.. code-block:: text

   Response builder: native module xlt_cells
   Response builder: built-in (this distribution has no native module)
   Response builder: built-in — native module xlt_cells failed to load: <reason>
   Response builder: built-in (native module is switched off by XLT_NATIVE_CELLS=0)

The third line is a warning: the module is in the distribution but could not
be loaded, and the server works the slower way.

To switch the module off (for example, to compare the two ways on your own
reports), set the ``XLT_NATIVE_CELLS=0`` environment variable for the server
processes and restart them.

------------------------------------------------------------

.. _install_windows_desktop:

Windows 10 / 11
---------------

On Windows 10 / 11 XLTable runs as a standalone executable — no additional
components are required. This is the fastest way to get started — the
:doc:`quickstart` guide covers this path end to end; for production
deployments on Windows Server with IIS, see :ref:`install_windows`.

The desktop distribution — **XLTable Desktop** — comes in two forms:

- **Installer** ``XLTable-<version>-setup.exe`` — the recommended path:
  a Next-Finish wizard that installs into your user profile, no
  administrator rights and no UAC prompt;
- **Portable zip** ``xltable-<version>-win64.zip`` — for locked-down
  environments where running installers is not allowed, or when you want
  the server on a USB stick / a custom folder. See :ref:`install_windows_zip`.

Installation
^^^^^^^^^^^^

1. Download ``XLTable-<version>-setup.exe`` from https://xltable.com/download
   and run it. Administrator rights are **not** required — the installer
   works entirely inside your user profile and never shows a UAC elevation
   prompt.

   .. note::

      The installer and ``XLTable.exe`` are digitally signed by
      **BR Systems LLP**. Windows may still show a blue *"Windows protected
      your PC"* dialog ("Microsoft Defender SmartScreen prevented an
      unrecognized app from starting") on the first run of a freshly
      downloaded installer while a new release builds up its download
      reputation — this is not a virus alert (the dialog is blue or red
      depending on the Windows build; the wording is what matters). Check
      the **Publisher** line — it must name BR Systems LLP (Windows prints
      the full certificate name, e.g. *"KZ, Astana, Astana, BR Systems
      LLP, BR Systems LLP"*); if the publisher line or the **Run anyway**
      button is not shown, click the small **More info** link first. Then
      **Run anyway** starts the installation. A dialog with *"Unknown
      publisher"* means the file was altered after download; download it
      again from the official page.

2. Walk through the wizard (License Agreement → Next → Install → Finish).
   The first page shows the :doc:`End User License Agreement <license>` —
   select **I accept the agreement** to continue (the same text is
   installed as ``EULA.txt`` next to ``XLTable.exe``; a silent install
   ``/SILENT`` skips the page and counts as acceptance). The installer:

   - installs XLTable into ``%LOCALAPPDATA%\Programs\XLTable``;
   - creates a Start menu shortcut **XLTable Desktop** (a desktop shortcut is an
     optional checkbox, off by default);
   - creates the cubes folder ``Documents\XLTable\cubes`` and points
     :confval:`CUBES_FOLDER` there — cube files stay in plain sight,
     editable in any SQL editor, and survive both updates and uninstall;
   - on later runs, updates the program files **without touching**
     ``settings.json``, the cubes, the cache or the logs.

3. Start the server from the Start menu (**XLTable Desktop**), or let the
   installer launch it on the finish page. The console window keeps the
   server alive — closing the window stops the server.

4. The installation runs as the **free desktop edition** out of the box: on
   an interactive first start the browser opens the **Quick start**
   checklist of the admin console (``http://127.0.0.1:5000/admin``, see
   :ref:`start_page`). It is connected to the **built-in demo data**
   (see :ref:`demo_data`), so Excel and AI assistants work immediately;
   your own warehouse connection is configured right there on the
   **Warehouse connection** page — ``settings.json`` does not have to be
   edited by hand (see :ref:`database_connections` and
   :ref:`settings_schema` for the file reference)

5. In Excel, connect to the server at ``http://127.0.0.1:5000``
   (prefer ``127.0.0.1`` over ``localhost`` — see the note in
   :doc:`excel`)

To run the **server edition** standalone instead, set
``"EDITION": "server"`` in ``settings.json`` (see :confval:`EDITION`),
configure the users, restart, then open the admin panel and activate the
license (see :ref:`obtaining_license`). Coming from the free edition, your
cube files need no changes — see :ref:`upgrade_from_free`.

.. note::

   The desktop installation is meant for one person on one machine: the
   free edition listens on ``127.0.0.1`` only and rejects network requests
   by design. For a multi-user server that Excel users reach over the
   network, use a production installation — :ref:`install_ubuntu` or
   :ref:`install_windows` (Windows Server with IIS).

.. _demo_data:

Built-in demo data
^^^^^^^^^^^^^^^^^^

The desktop edition ships with a demo warehouse, so a fresh installation
works without any warehouse of your own:

- ``demo\xltable_demo.duckdb`` next to ``XLTable.exe`` — a DuckDB file
  (about 40 MB) with a synthetic retail chain: 40 stores, 120 products,
  10 years (2017–2026) of sales, returns, cost and profit, a monthly sales
  plan, stock, and daily store traffic, receipts, staff hours and rent.
  The data contains patterns to explore with Excel or an AI assistant: a
  yearly trend with a 2020 dip, Black Friday peaks, a store that closed and
  stores that opened, a product with a high return rate, an outlier day and
  a gap in the data;
- two cubes, **Demo Sales** and **Demo Store Operations** — plain ``.sql``
  files that the server copies into the cubes folder
  (``Documents\XLTable\cubes``, or ``cubes`` next to the executable in the
  portable zip) on the first start, while the folder has no cubes of its
  own; a good starting point for your own cube definitions (the reference
  copies stay in ``demo\cubes`` next to ``XLTable.exe``);
- the factory ``settings.json`` points :confval:`SERVER_DB` ``DuckDB`` at
  that file (``"database": "demo/xltable_demo.duckdb"``, read-only).

Moving to your own data: open **Warehouse connection**, pick the connector,
enter the credentials and save. The demo cubes stay in the cubes folder as
examples of the cube format — against your warehouse they fail on the first
query (the ``demo`` schema does not exist there), so delete them or rewrite
them for your own tables. Updates never return a demo cube you deleted, and
uninstalling leaves the cubes folder alone.

.. _demo_return:

Returning to the demo data
""""""""""""""""""""""""""

The demo warehouse and the reference copies of the demo cubes stay in the
installation folder, so the demo can be brought back at any time:

1. Open **Warehouse connection**, choose the connector **DuckDB**, enter
   ``demo/xltable_demo.duckdb`` as the database file (the path is relative
   to the folder of ``XLTable.exe``; an absolute path works too), keep
   **Read-only** on and save. The connection is applied without a restart.
2. If you deleted the demo cubes, copy ``Demo Sales.sql`` and
   ``Demo Store Operations.sql`` from ``demo\cubes`` (next to
   ``XLTable.exe``) into your cubes folder — the path is shown on the
   Cubes page. The server picks up the files immediately.

Your own cubes are not affected either way; a cube written for your
warehouse simply fails while the demo connection is active, and works again
once you switch back.

Update
^^^^^^

Run the new ``XLTable-<version>-setup.exe`` — it installs over the
existing copy. If the server is running, the installer asks you to close
the console window first. ``settings.json`` (with your warehouse
connection), the cubes in ``Documents\XLTable\cubes``, the cache and the
logs are all preserved. If you upgrade from a release where the
application was called just *XLTable*, the Start menu shortcut is renamed
to **XLTable Desktop** automatically — the old shortcut is removed.

.. note::

   Upgrading from a release before 2.1.0 (zip-only, ``main.exe``): install
   with ``XLTable-<version>-setup.exe`` — the old extracted folder is not
   updated in place; delete it after moving ``settings.json`` (and your
   cubes folder, if you keep cubes next to the executable) into the new
   locations. Re-point anything that referenced ``main.exe`` — a Startup
   shortcut, a Task Scheduler action, a batch file, or the Claude Desktop
   extension (**Settings → Extensions → XLTable → Configure**).

Uninstall
^^^^^^^^^

Uninstall from **Settings → Apps → Installed apps → XLTable Desktop** (close the
server window first). Your cube files in ``Documents\XLTable\cubes`` are
**never** deleted. The uninstaller asks whether to also delete the
settings, cache and logs — by default they are kept, because
``settings.json`` stores your warehouse connection including the password;
keep them if you plan to install XLTable again. If you installed the
Claude Desktop extension, remove it in Claude Desktop itself
(**Settings → Extensions**).

Autostart
^^^^^^^^^

To start the server automatically at logon, put a shortcut to ``XLTable.exe``
into the Startup folder: press :kbd:`Win+R`, type ``shell:startup``, and copy
the shortcut there (the installed executable lives in
``%LOCALAPPDATA%\Programs\XLTable``). For unattended servers, use Task
Scheduler (trigger **At startup**, action — run ``XLTable.exe``).

.. _install_windows_zip:

Portable zip
^^^^^^^^^^^^

The zip archive contains the same distribution without an installer —
nothing is written outside the folder you extract it to, and the cubes
folder defaults to ``cubes`` next to the executable.

1. Download ``xltable-<version>-win64.zip`` from https://xltable.com/download.
   Before extracting, right-click the file → **Properties** → **Unblock** —
   otherwise Windows marks every extracted file as downloaded from the
   internet and warns on the first start.

2. Extract the archive to a folder of your choice, e.g. ``C:\xltable\``

   .. note::

      Pick a folder you can write to — ``settings.json``, the cache and the
      logs live next to ``XLTable.exe``. If the folder is read-only (for
      example, ``C:\Program Files\`` without administrator rights), the
      server reports the problem at startup and suggests moving to a folder
      in your user profile instead of failing silently.

3. Start the server by double-clicking ``XLTable.exe`` and continue from
   step 4 of the installer path above.

To update a portable installation:

1. Stop ``XLTable.exe`` (close the window or end the process in Task Manager)
2. Back up ``settings.json`` and the license file ``.lic`` (server edition)
3. Extract the new distribution archive into ``C:\xltable\``, overwriting existing files
4. Restore the backed-up ``settings.json`` and ``.lic``
5. Start ``XLTable.exe``

------------------------------------------------------------

.. _install_windows:

Windows Server (IIS)
--------------------

XLTable can be installed on Windows Server 2019+ behind IIS.
For a quick setup without IIS, the standalone installation described in
:ref:`install_windows_desktop` also works on Windows Server.

Prerequisites
^^^^^^^^^^^^^

**IIS Roles and Features** (Server Manager → Add Roles and Features):

- Role: **Web Server (IIS)**
- Under **Web Server → Application Development**: enable **CGI** (also enables FastCGI)
- Under **Web Server → Security**: enable **Windows Authentication** and **Basic Authentication**

- Network access to analytical databases
- Open ports 80 or 443 for Excel clients

Installation
^^^^^^^^^^^^

**1. Install Python 3.12.6**

Download and install Python 3.12.6 for Windows (64-bit). During installation, check **"Add Python to PATH"**.

**2. Create the application folder**

.. code-block:: bash

   mkdir C:\olap

**3. Extract the distribution archive**

Copy the distribution archive into ``C:\olap``, then extract it:

.. code-block:: bash

   cd C:\olap
   tar -xf xltable-<version>-windows_server.zip

The application folder will be at ``C:\olap\xltable\``.

**4. Create a virtual environment**

.. code-block:: bash

   cd C:\olap\xltable
   python -m venv .venv

**5. Install dependencies**

.. code-block:: bash

   C:\olap\xltable\.venv\Scripts\pip install -r requirements.lock

``requirements.lock`` pins the exact library versions the release was built
and tested with, so every installation gets the same environment.

**6. Configure settings**

Edit the configuration file ``C:\olap\xltable\setting\settings.json`` and fill in all required fields (database connections, users, etc.). The license file is not referenced from the configuration — upload it via the admin panel and it is stored as ``xltable.lic`` next to the server code.
A warehouse whose TLS certificate is issued by a cloud provider's or corporate
CA (a managed ClickHouse, Trino behind a corporate proxy) needs that CA in a
PEM file referenced by ``ca_cert`` in ``CREDENTIAL_DB``; for ClickHouse a CA
imported into the Windows certificate store (Trusted Root Certification
Authorities) works as well, for Trino only ``ca_cert`` does (:ref:`db_ca_cert`).

**7. Configure IIS with web.config**

Use the file ``C:\olap\xltable\web.config``. It configures FastCGI to run the application via the virtual environment Python interpreter.

Authentication is set to **Windows Authentication** and **Basic Authentication** (anonymous access disabled).
The ``<location>`` blocks at the end of the file open ``mcp``,
``oauth/authorize``, ``oauth/continue``, ``oauth/token``, ``oauth/register``,
``oauth/revoke`` and ``.well-known`` for anonymous access: MCP clients
authenticate there with OAuth 2.1 Bearer tokens that XLTable validates itself
(:ref:`mcp_oauth`). ``static`` and ``favicon.ico`` are anonymous as well —
the sign-in and consent pages load their styles and logo from there.
``oauth/sso`` — the silent single sign-on probe of the sign-in page — keeps
Windows Authentication with Basic switched off. Keep these blocks when you
edit the file; Excel and the admin console are not affected.

**8. Register the FastCGI application in IIS**

Open **IIS Manager → server node → FastCGI Settings → Add Application**:

- **Full Path:** ``C:\olap\xltable\.venv\Scripts\python.exe``
- **Arguments:** ``C:\olap\xltable\.venv\Lib\site-packages\wfastcgi.py``

**9. Point the IIS site to the application**

In **IIS Manager → Sites**, select **Default Web Site** (or create a dedicated site):

- **Basic Settings → Physical Path:** ``C:\olap\xltable``
- **Authentication:** disable **Anonymous Authentication**, enable **Windows Authentication** and **Basic Authentication** (matches the ``web.config`` from step 7)
- Restart the site

**10. Verify**

Open the admin panel in a browser at ``http://127.0.0.1/admin``.

In Excel, connect to the server at ``http://<server-name>/``.

Update
^^^^^^

1. Stop the IIS application pool (IIS Manager → Application Pools → Stop)
2. Back up ``settings.json`` and the license file ``.lic``
3. Extract the new distribution archive into ``C:\olap\xltable\``, overwriting existing files
4. Restore the backed-up ``settings.json`` and ``.lic``
5. Update dependencies (skip if ``requirements.lock`` did not change):

   .. code-block:: bash

      C:\olap\xltable\.venv\Scripts\pip install -r C:\olap\xltable\requirements.lock

6. Start the application pool

------------------------------------------------------------

.. _upgrade_from_free:

Upgrading from XLTable Desktop
------------------------------

The cube files created in the free desktop edition work on the server
edition **unchanged**: a cube is a connection-agnostic ``.sql`` file, and
both editions read the same definition text — there is nothing to migrate
or rewrite. Upgrading is a normal server installation plus your existing
files:

1. Install the server edition following this page — :ref:`install_ubuntu`
   or :ref:`install_windows`; a standalone Windows setup works too: set
   ``"EDITION": "server"`` in ``settings.json`` and restart (see
   :confval:`EDITION`).
2. Request and upload a license — :ref:`obtaining_license` (the free
   edition needs no license file; the server edition does).
3. Bring the cubes over: keep the folder source and copy the ``.sql``
   files into the server's :confval:`CUBES_FOLDER`, or store the
   definitions in the ``olap_definition`` table of the warehouse
   (:ref:`cube_definition_storage`) — the definition text is the same
   either way.
4. Define the users: ``USERS`` / ``USER_GROUPS`` / ``ADMIN_GROUPS`` in
   ``settings.json``, or Active Directory — see `Authentication`_ below.
5. In Excel, connect to the server address and sign in with the configured
   credentials (see :doc:`excel`) — instead of the anonymous
   ``http://127.0.0.1:5000`` of the free edition.

------------------------------------------------------------

.. _obtaining_license:

Obtaining a license
-------------------

XLTable requires a license file (``.lic``) to serve requests. To evaluate
the server, ask for a **Server Evaluation** license. It is the regular
XLTable Server with all features, free for 90 days, for 10 named users, and
it is for evaluation use. After 90 days the server stops answering queries
until a paid license is uploaded.

1. Install and start XLTable, then open the admin panel at
   ``http://<server>/admin`` (see :ref:`admin_panel`) and go to the
   **License** tab.
2. Copy the **server id** shown there.
3. Send it to us: the form at https://xltable.com/download-server,
   help@xltable.com or Telegram https://t.me/XLTable. We send the license
   file within one business day.
4. Upload the received ``.lic`` file using the form on the **License** tab.

The **License** tab also shows the current license details and, for licenses
limited by named users, the occupied seats. Licensing is per **named user** —
see :doc:`faq` for how seats are counted and released.

When upgrading XLTable, keep the ``.lic`` file together with
``settings.json`` — both are backed up and restored by the update procedure.

------------------------------------------------------------

Authentication
--------------

XLTable supports two authorization modes: local authentication
defined in ``settings.json`` and integration with Active Directory(LDAP).

Local authorization
^^^^^^^^^^^^^^^^^^^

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
^^^^^^^^^^^^^^^^^^^^^^^^^^^^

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
^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^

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
""""""""""""""""""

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

------------------------------------------------------------

.. _admin_panel:

Admin panel
-----------

XLTable includes a built-in admin panel for monitoring and managing the server.

URL
^^^

The admin panel is available at:

.. code-block:: text

   http://<server>/admin

Access is granted to users who belong to a group listed in ``ADMIN_GROUPS``.

Configure admin access
^^^^^^^^^^^^^^^^^^^^^^

Add the ``ADMIN_GROUPS`` section to ``settings.json``:

.. code-block:: json

   "ADMIN_GROUPS": ["olap_admins"]

To access the admin panel, log in as a user whose group is listed in ``ADMIN_GROUPS``.
For local users, the group is assigned via ``USER_GROUPS``; for AD users — via Active Directory group membership.

Features
^^^^^^^^

The admin panel is organized as a left-side menu of sections, each section
holding one or more pages. The menu skeleton is the same in both editions:

- **Quick start** and **Create cube** — standalone menu items above the
  sections, *free desktop edition only*: the onboarding checklist (see
  :ref:`start_page`) and the cube wizard (see :ref:`cube_autogen`); the list
  of cubes with their status is the **Cubes** page of the web application
  (:doc:`web_cubes`), opened from the header;
- **Connection**: Warehouse connection (see :doc:`connection`; read-only
  with a **Test connection** button on the server edition, editable in the
  free desktop edition);
- **Administration**: Server status, License, Seats, Cache;
- **Help**: Connect Excel & AI (how to point Excel PivotTables and MCP
  clients at this server — the Excel breadcrumb and, in the free edition,
  ready-to-copy AI client configs; on the server edition the page shows the
  addresses and sign-in rules and links :ref:`mcp_clients` for per-client
  configs), Resources, plus Get the server edition (*free desktop edition
  only* — what the server edition adds and how to get it; the cube files
  created in the free edition work on the server unchanged).

Every page header carries a **Docs ↗** link that opens the section of this
documentation describing that page.

The open page is addressable: the URL hash selects a page (for example,
``/admin#cache`` opens the Cache page), and the page you were on is restored
after a browser reload.

The pages:

- **Server status** — confirms the server is running, shows the active
  database backend, the active cache backend (``sqlite`` — cache local to
  this machine, or ``redis`` with the server address — cache shared by the
  whole cluster; the actual mode after a possible fallback, see
  :doc:`cache`) and the settings file in use with the time it was last
  loaded (``settings.json`` is re-read automatically when it changes, see
  :ref:`settings_schema`).
- **License** — current license details, the server ID to send to the vendor
  when requesting a license, and the license file upload form. In the free
  desktop edition the page simply notes that no license file is required.
- **Seats** — the registry of **named user seats** when the license limits
  the number of named users: which users occupy the licensed seats, when
  each was first and last seen, and a **Release** button per seat. In the
  free desktop edition the page simply explains that seats come with a
  server edition license (one local user needs none). Licensing is per *named* user — a seat is taken on the
  first request of a user (whichever interface it comes through — Excel/XMLA
  or MCP) and is not freed by signing out or clearing the cache; it is
  released automatically after a period of inactivity defined by the license
  (30 days by default) or manually with the **Release** button (which also
  signs that user out). When all seats are taken, a new user gets a clear
  "Named user limit reached" message in Excel.
- **Cache** — cache overview and management (how the cache is organized is
  described in :doc:`cache`):

  - a per-user table showing active sessions, the number of cached entries
    and the time of the last activity, with a **Sign out** button that drops
    the sessions of a single user without affecting the others; when
    database visibility is configured (:confval:`DATABASES` /
    :confval:`GROUP_DATABASES`), a **Databases** column shows which
    databases each user sees;
  - statistics of the shared SQL result cache (entries, size, hit rate).
    Hit/miss counters accumulate since the last reset — they survive restarts
    and cache clearing; the **Reset stats** button starts counting from zero,
    without touching the cached entries;
  - **Clear Metadata Cache** — removes cached cube definitions, schema lists
    and query results while keeping users signed in. Use it after editing a
    cube so the new definition is picked up immediately (it is also picked up
    automatically within :confval:`METADATA_CACHE_TTL`);
  - **Clear All Cache** — removes all cached session data. Users will need to
    re-authenticate after the cache is cleared.
  - when file export is enabled (:confval:`EXPORT`), an **Exports** block
    with the current jobs, files and their total size, and a **Clear Export
    Jobs and Files** button (see :ref:`export_settings`).
- **Resources** — direct links to the XLTable documentation and support.

In the **free desktop edition** the admin console is the analyst's main
workspace: the menu starts with two standalone items — **Quick start**, the
onboarding checklist described in :ref:`start_page`, and **Create cube**, a
web wizard that generates a cube from one warehouse table (see
:ref:`cube_autogen`) — and the Help section additionally offers **Get the
server edition**. The cubes themselves — the live list of the cubes folder
with the parse status of each file, the problems with line numbers, the
structure and a preview — are on the **Cubes** page of the web application
(:doc:`web_cubes`), one click away in the header. Everything else,
including the License and Cache pages, is the same as described above.

------------------------------------------------------------

.. _start_page:

Quick start page and first launch (XLTable Desktop)
----------------------------------------------------

The free desktop edition guides the first launch end to end: run
``XLTable.exe`` → the browser opens on the **Quick start** page of the admin
console → four steps later a PivotTable and an AI agent are looking at
your data.

**Automatic browser launch.** ``XLTable.exe`` always starts the server. On
every interactive start (the exe was started by a person, not by a
scheduler or a service) the browser opens on the admin console
automatically after the server is up — on the Quick start page. A non-interactive
start never opens anything — the addresses are still written to the server
log. The cubes folder itself is created automatically at startup when it
does not exist yet.

**The console window.** On an interactive start the window begins with a
short header: the product name and edition, a reminder that closing the
window stops the server, the admin console address (with a note on whether
the browser was opened automatically) and the cubes folder with the number
of cubes in it. Below the header follows the server log — at startup a
single summary line (version, edition, cache backend, threads, serving
address, cube count), useful when reporting a problem. The files in the
``log`` folder next to the executable always keep the full detailed log,
regardless of what the console shows.

**Repeated launch.** Starting ``XLTable.exe`` while the server is already
running does not fail with a "port is busy" error: the second window
detects the running server, opens the admin console in the browser
(interactive start only) and quietly exits — instantly, before any heavy
startup work. If the port is occupied by another program — 5000 is a
popular development port — the console prints a clear message with the
port number and the path to ``settings.json`` where to change
``SERVER_PORT``. An older XLTable (``main.exe`` from a release before
2.1.0) still running on the port is reported as another program — close
its window instead of changing the port.

**The Quick start page** is the default landing page of the admin console;
after all four steps are done it shows an "all done" banner with a link to
the **Cubes** page of the web application and stays in the menu as a
reference. While the onboarding is in progress, the pages involved in the
steps (Warehouse connection, the Create cube wizard) show a link back to
Quick start, so it is easy to return to the plan after finishing a step.
It is a checklist of four steps, and the status of every step is derived
from real system facts — there is nothing to tick manually:

1. **Connect your warehouse** — green once the credentials are set and a
   connection to the warehouse has actually succeeded (a successful *Test
   connection* on the Warehouse connection page, or any successful warehouse
   query); otherwise the page offers a button to the **Warehouse
   connection** page.
2. **Create your first cube** — green once the cubes folder contains at
   least one valid ``.sql`` cube (parsed by the same parser that serves
   Excel); otherwise a button leads to the **Create cube** wizard.
3. **Connect Excel** — green after the first request from Excel reaches the
   server. The step leads to the **Connect Excel & AI** page (Help
   section), which shows the exact breadcrumb: **Data → Get Data → From
   Database → From Analysis Services** (not the neighbouring *…Database
   (Import)* item), server name ``http://127.0.0.1:<port>``, no login
   needed. Excel talks to the server
   through the MSOLAP provider, which normally ships with Office; if Excel
   cannot find Analysis Services, see :doc:`excel`.
4. **Connect an AI agent** — green after the first agent request reaches
   the built-in MCP endpoint, whichever client it comes from. The step
   leads to the same **Connect Excel & AI** page, which offers a choice of
   clients with ready-to-copy configs: **Claude Desktop** (the recommended
   one-click ``xltable.mcpb`` extension shipped next to ``XLTable.exe``),
   **Copilot in VS Code**, **Claude Code**, a **local model** in LM Studio
   (zero egress — nothing leaves the machine), or any other MCP client with
   a universal JSON config (see :ref:`mcp_clients`).

The statuses update live while the page is open. The completed checkmarks
of steps 3–4 are stored in the server cache and survive restarts and
``settings.json`` changes (saving the connection is itself an onboarding
step and does not reset the checklist); the only operation that resets
them is **Clear All Cache** on the Cache page (steps 1–2 are then
recomputed from the configuration and the cubes folder).

------------------------------------------------------------

Database connections
--------------------

XLTable connects directly to analytical databases and executes SQL queries
on their side. All connections are defined centrally in the ``settings.json``
file and reused across OLAP cubes — configuration examples for every
supported database are collected on the :doc:`databases` page.

------------------------------------------------------------

.. _install_multi_server:

Scaling to multiple servers (Redis cache)
-----------------------------------------

A single XLTable machine already runs several worker processes behind the
Apache front (nginx on installations made before 2.1.1; see
:ref:`install_ubuntu`). When one machine is not enough, run XLTable on
several servers and let them share one cache through Redis: set
``CACHE_BACKEND`` to ``redis`` in ``settings.json`` on every server.

.. code-block:: json

    "CACHE_BACKEND": "redis",
    "REDIS_URL": "redis://:yourpassword@redis-host:6379/0"  

With a shared cache every server can handle every request, so a load
balancer in front of the servers needs no sticky sessions — plain
round-robin works:

.. code-block:: nginx

   upstream xltable {
       least_conn;
       server 10.0.0.11:80;
       server 10.0.0.12:80;
   }

   server {
       listen 80;
       client_max_body_size 16m;
       location / {
           proxy_pass http://xltable;
           proxy_read_timeout 600s;   # heavy reports may run for minutes
           proxy_set_header Authorization $http_authorization;
       }
   }

What the shared cache gives you:

- a session opened through one server is valid on all of them — Excel
  refreshes keep working no matter where the balancer sends them;
- **Cancel** works across servers: a query started on one server can be
  cancelled by a request that lands on another (except Databricks and
  embedded DuckDB, where the query is interrupted in-process and the Cancel
  request must reach the server process running the query);
- the licensed named-user seats are counted across all servers, not per
  server — the seat registry is shared by the whole cluster;
- **Clear All Cache** / **Clear Metadata Cache** in the admin panel of any
  server take effect for the whole cluster.

.. warning::

   - ``settings.json`` must be **identical on all servers**. Every server
     checks a fingerprint of its configuration against the shared cache and
     clears the cache on mismatch — servers with different configurations
     would keep wiping the cache for each other. Deploy configuration
     changes to all servers together.
   - Run the **same XLTable version on all servers** and keep their clocks
     synchronized (NTP). The servers read and clear each other's cached
     entries, so upgrade the servers of a cluster together. After an
     upgrade from a version before 2.1.7, click **Clear Metadata Cache**
     once: it removes the responses stored by the earlier version and
     frees their memory in Redis.
   - The Redis instance must **not be reachable by anyone but the XLTable
     servers**: protect it with a password (``requirepass`` /  ACL), keep it
     on a private network. Cached entries carry session authorization state,
     and anyone able to write to this Redis can effectively execute code on
     the XLTable servers.

When ``CACHE_BACKEND`` is not set (or set to ``sqlite``), XLTable keeps the
default single-machine cache shared by the worker processes of that machine.
If the ``redis`` backend is misconfigured (missing ``REDIS_URL``), the
server logs an error and falls back to the SQLite cache instead of failing
to start.

