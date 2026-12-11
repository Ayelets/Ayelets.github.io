// outline-all-text.jsx
// ממיר את כל הטקסטים במסמך האינדיזיין הפתוח לצורות (Create Outlines), לקראת דפוס.
// הסקריפט שומר קודם עותק חדש בשם "<שם הקובץ>_outlines.indd" ועובד רק עליו,
// כך שהקובץ המקורי נשאר עם טקסט שאפשר לערוך.

#target indesign

(function () {
    if (app.documents.length === 0) {
        alert("אין מסמך פתוח.");
        return;
    }

    var doc = app.activeDocument;

    if (!doc.saved || doc.modified) {
        alert("יש לשמור את המסמך לפני הרצת הסקריפט (File > Save).");
        return;
    }

    if (!confirm(
        "הסקריפט ישמור עותק בשם \"_outlines\" וימיר בו את כל הטקסטים לצורות.\n" +
        "הקובץ המקורי לא ישתנה.\n\nלהמשיך?")) {
        return;
    }

    // שמירת עותק ומעבר לעבודה עליו
    var orig = doc.fullName;
    var base = orig.name.replace(/\.indd$/i, "");
    var copyFile = new File(orig.parent.fsName + "/" + base + "_outlines.indd");
    doc = doc.save(copyFile);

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

    doc.save();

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
    msg += "\nהעותק נשמר בשם:\n" + copyFile.name;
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
    win.show();

    for (i = 0; i < containers.length; i++) {
        var c = containers[i];
        if (i % 5 === 0) {
            bar.value = i;
            label.text = i + " / " + containers.length;
            win.update();
        }
        try {
            if (!c.isValid) { continue; }
            try { if (c.locked) { c.locked = false; } } catch (e3) {}
            if (c.texts.length === 0 || c.texts[0].characters.length === 0) { continue; }
            c.texts[0].createOutlines(true); // true = מחיקת הטקסט המקורי
            report.outlined++;
        } catch (e) {
            var where = "";
            try { where = c.parentPage ? "עמוד " + c.parentPage.name : "מחוץ לעמוד"; } catch (e2) {}
            report.failed.push(where + ": " + e.message);
        }
    }

    win.close();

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
