// outline-all-text.jsx
// עובר על כל העמודים, ובכל עמוד כפול ממיר כל מסגרת טקסט לצורות -
// בדיוק כמו לבחור מסגרת עם החץ השחור וללחוץ Type > Create Outlines.
// מסגרות בשכבות נעולות או מוסתרות, ומסגרות נעולות, לא נוגעים בהן (כמו בבחירה ידנית).
// המסמך נשמר אחרי כל עמוד כפול.

#target indesign

(function () {
    if (app.documents.length === 0) { alert("אין מסמך פתוח."); return; }
    var doc = app.activeDocument;
    if (!doc.saved) { alert("יש לשמור את המסמך פעם אחת לפני ההרצה."); return; }
    if (!confirm("להמיר את כל מסגרות הטקסט במסמך לצורות?\nהמסמך יישמר אחרי כל עמוד כפול.")) { return; }

    var oldRedraw = app.scriptPreferences.enableRedraw;
    app.scriptPreferences.enableRedraw = false;

    var win = new Window("palette", "ממיר טקסט לצורות...");
    win.alignChildren = "fill";
    var bar = win.add("progressbar", undefined, 0, doc.spreads.length);
    bar.preferredSize.width = 350;
    var label = win.add("statictext", undefined, "");
    win.show();

    var done = 0, failed = [];

    try {
        for (var s = 0; s < doc.spreads.length; s++) {
            var spread = doc.spreads[s];
            bar.value = s;
            label.text = "עמוד כפול " + (s + 1) + " מתוך " + doc.spreads.length;
            win.update();

            // כל מסגרות הטקסט בעמוד הכפול, כולל בתוך קבוצות
            var frames = [];
            var items = spread.allPageItems;
            for (var i = 0; i < items.length; i++) {
                if (items[i] instanceof TextFrame) { frames.push(items[i]); }
            }

            // מהסוף להתחלה, כך שמסגרת שנמצאת בתוך מסגרת אחרת מומרת קודם
            for (var f = frames.length - 1; f >= 0; f--) {
                var tf = frames[f];
                try {
                    if (!tf.isValid) { continue; }
                    if (tf.contents === "") { continue; }
                    if (tf.locked || tf.itemLayer.locked || !tf.itemLayer.visible) { continue; }
                    tf.createOutlines(true);
                    done++;
                } catch (e) {
                    var page = "";
                    try { page = tf.parentPage ? tf.parentPage.name : "?"; } catch (e2) {}
                    failed.push("עמוד " + page + ": " + e.message);
                }
            }

            doc.save();
        }
    } finally {
        win.close();
        app.scriptPreferences.enableRedraw = oldRedraw;
    }

    var msg = "הסתיים, והמסמך נשמר.\nמסגרות שהומרו: " + done;
    if (failed.length > 0) {
        msg += "\n\nלא הומרו (" + failed.length + "):\n" + failed.slice(0, 15).join("\n");
    }
    alert(msg);
})();
