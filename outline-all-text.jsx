// outline-all-text.jsx
// ממיר את כל הטקסטים במסמך האינדיזיין הפתוח לצורות (Create Outlines), לקראת דפוס.
// השינויים נעשים על המסמך הפתוח עצמו. הסקריפט לא שומר אוטומטית,
// וכל ההמרה מתבטלת ב-Undo אחד.

#target indesign

(function () {
    if (app.documents.length === 0) {
        alert("אין מסמך פתוח.");
        return;
    }

    var doc = app.activeDocument;

    if (!confirm(
        "הסקריפט ימיר את כל הטקסטים במסמך הזה לצורות.\n" +
        "השינוי נעשה על הקובץ הפתוח עצמו (לא על עותק).\n\nלהמשיך?")) {
        return;
    }

    var report = { outlined: 0, failed: [], overset: 0, left: 0 };

    // האצה: בלי ציור מחדש של המסך ובלי בדיקת Preflight חיה בזמן הריצה
    var oldRedraw = app.scriptPreferences.enableRedraw;
    var oldPreflight = null;
    app.scriptPreferences.enableRedraw = false;
    try { oldPreflight = app.preflightOptions.preflightOff; app.preflightOptions.preflightOff = true; } catch (e) {}

    try {
        app.doScript(function () {
            outlineAll(doc, report);
        }, ScriptLanguage.JAVASCRIPT, [], UndoModes.FAST_ENTIRE_SCRIPT, "Outline all text");
    } finally {
        app.scriptPreferences.enableRedraw = oldRedraw;
        try { if (oldPreflight !== null) { app.preflightOptions.preflightOff = oldPreflight; } } catch (e) {}
    }

    var msg = "הסתיים.\n\n" +
        "מסגרות טקסט שהומרו: " + report.outlined + "\n";
    if (report.overset > 0) {
        msg += "\nאזהרה: ב-" + report.overset +
            " טקסטים היה טקסט עודף (Overset) שלא נכנס למסגרת. הטקסט העודף לא הומר.\n";
    }
    if (report.failed.length > 0) {
        msg += "\nלא הצליח להמיר (" + report.failed.length + "):\n" +
            report.failed.slice(0, 15).join("\n") +
            (report.failed.length > 15 ? "\n..." : "") + "\n";
    }
    if (report.left > 0) {
        msg += "\nנשארו " + report.left +
            " טקסטים שלא הומרו (למשל טקסט בתוך טבלאות). כדאי לבדוק אותם ידנית.\n";
    }
    msg += "\nהמסמך לא נשמר אוטומטית: בדקי אותו ושמרי (Ctrl+S).\n" +
        "לביטול כל ההמרה: Edit > Undo (Ctrl+Z) פעם אחת.";
    alert(msg);
})();

function outlineAll(doc, report) {
    var i, j;

    // פתיחת שכבות נעולות/מוסתרות (ושחזור בסוף)
    var layerStates = [];
    for (i = 0; i < doc.layers.length; i++) {
        var L = doc.layers[i];
        layerStates.push({ layer: L, locked: L.locked, visible: L.visible });
        L.locked = false;
        L.visible = true;
    }

    // איסוף כל המסגרות של כל הסיפורים (כולל עמודי מאסטר וטקסט על נתיב).
    // מסגרות משורשרות מעובדות מהאחרונה לראשונה, כדי שהטקסט לא יזרום מחדש.
    var containers = [];
    for (i = doc.stories.length - 1; i >= 0; i--) {
        var story = doc.stories[i];
        if (story.overflows) { report.overset++; }
        var tc = story.textContainers;
        for (j = tc.length - 1; j >= 0; j--) {
            containers.push(tc[j]);
        }
    }

    // חלון התקדמות
    var win = new Window("palette", "ממיר טקסט לצורות...");
    win.alignChildren = "fill";
    var bar = win.add("progressbar", undefined, 0, containers.length);
    bar.preferredSize.width = 350;
    var label = win.add("statictext", undefined, "0 / " + containers.length);
    var detail = win.add("statictext", undefined, "", { multiline: true });
    detail.preferredSize.height = 40;
    win.show();

    // קובץ יומן על שולחן העבודה: נכתב לפני כל מסגרת, כך שאם אינדיזיין נתקע
    // אפשר לראות בשורה האחרונה איזו מסגרת גרמה לזה.
    var log = new File(Folder.desktop.fsName + "/outline-log.txt");
    log.encoding = "UTF-8";
    log.open("w"); log.writeln("outline-all-text log"); log.close();

    for (i = 0; i < containers.length; i++) {
        var c = containers[i];
        try {
            if (!c.isValid) { continue; }
            try { if (c.locked) { c.locked = false; } } catch (e3) {}
            if (c.texts.length === 0 || c.texts[0].characters.length === 0) { continue; }

            var info = describe(c);
            bar.value = i;
            label.text = (i + 1) + " / " + containers.length;
            detail.text = info;
            win.update();
            log.open("a"); log.writeln((i + 1) + " / " + containers.length + "  " + info); log.close();

            c.texts[0].createOutlines(true); // true = מחיקת הטקסט המקורי
            report.outlined++;
        } catch (e) {
            var where = "";
            try { where = c.parentPage ? "עמוד " + c.parentPage.name : "מחוץ לעמוד"; } catch (e2) {}
            report.failed.push(where + ": " + e.message);
        }
    }

    win.close();
    log.open("a"); log.writeln("DONE"); log.close();

    // ספירת טקסט שנשאר
    for (i = 0; i < doc.stories.length; i++) {
        try {
            if (doc.stories[i].characters.length > 0) { report.left++; }
        } catch (e) {}
    }

    // שחזור מצב השכבות
    for (i = 0; i < layerStates.length; i++) {
        try {
            layerStates[i].layer.visible = layerStates[i].visible;
            layerStates[i].layer.locked = layerStates[i].locked;
        } catch (e) {}
    }
}

// תיאור קצר של מסגרת: עמוד + תחילת הטקסט
function describe(c) {
    var where = "מחוץ לעמוד";
    try { if (c.parentPage) { where = "עמוד " + c.parentPage.name; } } catch (e) {}
    var txt = "";
    try { txt = String(c.texts[0].contents).replace(/[\r\n\t]+/g, " ").substr(0, 40); } catch (e) {}
    return where + ": \"" + txt + "\"";
}
