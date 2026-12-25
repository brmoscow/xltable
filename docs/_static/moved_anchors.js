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
