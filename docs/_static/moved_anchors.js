// Sections that moved to another page: old links with an anchor
// (bookmarks, e-mails, chats, released builds) open the new page.
// When a section moves, add it here: old page -> new page -> anchors.
(function () {
    var moved = {
        "cubes": {
            "calculations": [
                "calculated-fields",
                "what-an-expression-may-contain",
                "division-by-zero-and-null",
                "empty-cells",
                "cube-empty-cells",
                "combining-measures-from-different-groups-full-join",
                "evaluation-order-filters-first-totals-recomputed",
                "display-translation-format-folder",
                "typical-examples",
                "jinja-in-expressions",
                "smart-measures",
                "the-calendar",
                "previous-period-offset",
                "share-without-a-dimension-exclude",
                "value-at-a-date-semi",
                "semi-measures",
                "what-the-tag-does-inside",
                "limits"
            ],
            "roles": [
                "user-roles",
                "cube-user-roles",
                "row-level-security-from-a-warehouse-table",
                "access-filters-user",
                "where-the-groups-come-from",
                "several-roles-and-users-that-match-none",
                "typical-schemes",
                "checking-that-a-role-works"
            ],
            "sql_generation": [
                "sql-generation-logic",
                "two-stage-sql-form-pre-aggregation-friendly",
                "sql-form-two-stage",
                "level-ids-for-starrocks-materialized-views-key",
                "level-keys"
            ]
        },
        "changelog": {
            "changelog_archive": [
                "version-2-1-4-2026-10-18",
                "version-2-1-3-2026-10-08",
                "version-2-1-2-2026-09-11",
                "version-2-1-1-2026-09-01",
                "version-2-1-0-2026-08-16",
                "version-2-0-19-2026-08-05",
                "version-2-0-18-2026-07-29",
                "version-2-0-17-2026-07-18",
                "version-2-0-16-2026-07-10",
                "version-2-0-15-2026-07-04",
                "version-2-0-14-2026-07-01",
                "version-2-0-13-2026-06-18",
                "version-2-0-12-2026-05-22",
                "version-2-0-11-2026-04-01",
                "version-2-0-10-2026-03-19"
            ]
        },
        "install": {
            "authentication": [
                "authentication",
                "local-authorization",
                "active-directory-integration",
                "single-sign-on-on-linux-an-authenticating-front",
                "linux-sso",
                "when-sign-in-fails"
            ]
        },
        "mcp": {
            "mcp_server": [
                "server-edition",
                "one-service-account-many-users-x-effective-user",
                "mcp-effective-user",
                "mcp-oauth",
                "logging-and-cache",
                "mcp-logging"
            ]
        }
    };

    var page = location.pathname.split('/').pop().replace(/\.html$/, '');
    var anchor = location.hash.slice(1);
    var targets = moved.hasOwnProperty(page) ? moved[page] : {};
    for (var target in targets) {
        if (targets[target].indexOf(anchor) !== -1) {
            location.replace(target + '.html' + location.search + location.hash);
            return;
        }
    }
})();
