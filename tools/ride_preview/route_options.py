"""Draws Lakbay's "Routing options" screen from the app's own resource files.

The screen is native Android (RoutingOptionsFragment with a TabLayout and one page per travel mode), so it
cannot run in a browser. This module reads the real layouts, strings, colours and icons and lays them out the
way the layouts describe, so the options, their order, labels, icons and theme colours come straight from the
app. Spacing and Material switch shapes follow the layout attributes and Material 3 defaults; pixel details
can differ slightly from a phone.
"""
import base64
import html
import pathlib
import re
import xml.etree.ElementTree as ET

REPO = pathlib.Path(__file__).resolve().parent.parent.parent
RES = REPO / "android/app/src/main/res"
A = "{http://schemas.android.com/apk/res/android}"
APP = "{http://schemas.android.com/apk/res-auto}"

# RoutingOptionsFragment.OptionsPagerAdapter / TabLayoutMediator order.
TABS = [
    {"key": "walking", "layout": "fragment_walking_options", "icon": "ic_pedestrian", "label": "pedestrian"},
    {"key": "bicycle", "layout": "fragment_cycling_options", "icon": "ic_bike", "label": "bicycle"},
    {"key": "car", "layout": "fragment_driving_options", "icon": "ic_car", "label": "vehicle"},
    {"key": "motorcycle", "layout": "fragment_driving_options", "icon": "ic_motorcycle", "label": "routing_profile_motorcycle"},
]


def _values(kind, folders):
    out = {}
    for folder in folders:
        for file in sorted((RES / folder).glob("*.xml")):
            try:
                root = ET.parse(file).getroot()
            except ET.ParseError:
                continue
            for el in root.iter(kind):
                out[el.get("name")] = "".join(el.itertext()).strip()
    return out


def _strings():
    s = _values("string", ["values"])
    return {k: v.replace("\\'", "'").replace('\\"', '"') for k, v in s.items()}


def _colors(dark):
    c = _values("color", ["values"])
    if dark:
        c.update(_values("color", ["values-night"]))
    return c


def _css(value, colors, depth=0):
    """Resolves @color/x or #AARRGGBB / #RRGGBB / #RGB to a CSS colour."""
    if value.startswith("@color/") and depth < 8:
        return _css(colors[value[7:]], colors, depth + 1)
    if value == "@android:color/white":
        return "#ffffff"
    if value == "@android:color/black":
        return "#000000"
    h = value.lstrip("#")
    if len(h) == 3:
        h = "".join(ch * 2 for ch in h)
    if len(h) == 8:
        a, r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4, 6))
        return f"rgba({r},{g},{b},{a / 255:.3f})"
    return "#" + h


def theme(dark):
    """The values MwmTheme resolves for this screen (values/themes.xml and values-night/themes.xml)."""
    c = _colors(dark)
    col = lambda name: _css("@color/" + name, c)
    return {
        "statusBar": col("bg_statusbar"),
        "primary": col("bg_primary"),          # colorPrimary: toolbar, switch track, tab indicator
        "onPrimary": col("md_theme_onPrimary"),
        "toolbarText": col("text_light"),      # MwmWidget.ToolbarStyle titleTextColor
        "surface": col("md_theme_surface"),    # Material 3 TabLayout background
        "onSurfaceVariant": col("md_theme_onSurfaceVariant"),
        "outline": col("md_theme_outline"),
        "trackOff": col("md_theme_surfaceContainerHighest"),
        "appBackground": col("bg_app"),
        "text": col("text_light") if dark else col("text_dark"),
        "textSecondary": col("text_light_subtitle") if dark else col("text_dark_subtitle"),
        "iconTint": col("white_primary") if dark else col("black_54"),
        "switchOn": _night_switch_track(c) if dark else col("bg_primary"),
    }


def _night_switch_track(colors):
    """Checked track colour of the dark theme's materialSwitchStyle, or colorPrimary when none is set."""
    night = (RES / "values-night/themes.xml").read_text(encoding="utf-8")
    selector = RES / "color/switch_track_night.xml"
    if "materialSwitchStyle" not in night or not selector.exists():
        return _css("@color/bg_primary", colors)
    for item in ET.parse(selector).getroot():
        if item.get(A + "state_checked") == "true" and item.get(A + "state_enabled") is None:
            return _css(item.get(A + "color"), colors)
    return _css("@color/bg_primary", colors)


def _vector_svg(name, size=24):
    """Converts an Android vector drawable to inline SVG, painted in currentColor like app:tint does."""
    root = ET.parse(RES / "drawable" / f"{name}.xml").getroot()
    vw, vh = root.get(A + "viewportWidth"), root.get(A + "viewportHeight")

    def node(el):
        tag = el.tag
        if tag == "group":
            t = []
            tx, ty = el.get(A + "translateX", "0"), el.get(A + "translateY", "0")
            if tx != "0" or ty != "0":
                t.append(f"translate({tx} {ty})")
            px, py = el.get(A + "pivotX", "0"), el.get(A + "pivotY", "0")
            if el.get(A + "rotation"):
                t.append(f"rotate({el.get(A + 'rotation')} {px} {py})")
            sx, sy = el.get(A + "scaleX"), el.get(A + "scaleY")
            if sx or sy:
                t.append(f"translate({px} {py}) scale({sx or 1} {sy or 1}) translate(-{px} -{py})")
            inner = "".join(node(ch) for ch in el)
            return f'<g transform="{" ".join(t)}">{inner}</g>' if t else f"<g>{inner}</g>"
        if tag == "path":
            d = html.escape(el.get(A + "pathData", ""))
            fill = el.get(A + "fillColor")
            stroke = el.get(A + "strokeColor")
            visible = lambda v: v and v not in ("@android:color/transparent", "#00000000")
            attrs = [f'd="{d}"', f'fill="{"currentColor" if visible(fill) else "none"}"']
            if el.get(A + "fillType", "").lower() == "evenodd":
                attrs.append('fill-rule="evenodd"')
            if el.get(A + "fillAlpha"):
                attrs.append(f'fill-opacity="{el.get(A + "fillAlpha")}"')
            if visible(stroke):
                attrs += ['stroke="currentColor"', f'stroke-width="{el.get(A + "strokeWidth", "1")}"',
                          f'stroke-linecap="{el.get(A + "strokeLineCap", "butt")}"',
                          f'stroke-linejoin="{el.get(A + "strokeLineJoin", "miter")}"']
            return "<path " + " ".join(attrs) + "/>"
        return ""

    body = "".join(node(ch) for ch in root)
    return f'<svg viewBox="0 0 {vw} {vh}" width="{size}" height="{size}" aria-hidden="true">{body}</svg>'


def _tab_icon(name):
    """Tab icons: vector if one exists, otherwise the xxhdpi bitmap used as a tinted mask."""
    if (RES / "drawable" / f"{name}.xml").exists():
        return "svg", _vector_svg(name, 48)
    for density in ("drawable-xxhdpi", "drawable-xhdpi", "drawable-hdpi"):
        file = RES / density / f"{name}.webp"
        if file.exists():
            return "mask", "data:image/webp;base64," + base64.b64encode(file.read_bytes()).decode()
    return "svg", ""


def _rows(layout, strings):
    """Option rows in layout order, following <include> into merged layouts."""
    rows, note = [], None
    root = ET.parse(RES / "layout" / f"{layout}.xml").getroot()

    def walk(el):
        nonlocal note
        for ch in el:
            if ch.tag == "include":
                walk(ET.parse(RES / "layout" / (ch.get("layout").split("/")[1] + ".xml")).getroot())
                continue
            if ch.tag.endswith("LinearLayout") and ch.get(A + "orientation") == "horizontal":
                icon = text = switch = None
                for item in ch:
                    if item.tag.endswith("ShapeableImageView"):
                        icon = item.get(APP + "srcCompat").split("/")[1]
                    elif item.tag.endswith("MaterialTextView"):
                        text = strings[item.get(A + "text").split("/")[1]]
                    elif item.tag.endswith("MaterialSwitch"):
                        switch = item.get(A + "id").split("/")[1]
                if text and switch:
                    rows.append({"icon": icon, "text": text, "id": switch})
                continue
            if ch.tag.endswith("MaterialTextView") and ch.get(A + "id") == "@+id/motorcycle_routing_note":
                note = strings[ch.get(A + "text").split("/")[1]]
                continue
            walk(ch)

    walk(root)
    return rows, note


def render(dark=False, mode="car"):
    strings = _strings()
    t = theme(dark)
    keys = [tab["key"] for tab in TABS]
    # RoutingOptionsFragment opens Walking for any other router.
    current = keys.index(mode) if mode in keys else 0
    tabs_html, pages_html = [], []
    for i, tab in enumerate(TABS):
        kind, icon = _tab_icon(tab["icon"])
        label = html.escape(strings[tab["label"]])
        inner = icon if kind == "svg" else f'<span class="mask" style="--icon:url({icon})"></span>'
        tabs_html.append(f'<button role="tab" aria-selected="{str(i == current).lower()}" aria-label="{label}" '
                         f'data-i="{i}">{inner}</button>')
        rows, note = _rows(tab["layout"], strings)
        parts = []
        for row in rows:
            parts.append(
                f'<div class="row"><span class="icon">{_vector_svg(row["icon"])}</span>'
                f'<span class="text">{html.escape(row["text"])}</span>'
                f'<input type="checkbox" role="switch" aria-label="{html.escape(row["text"])}" data-id="{row["id"]}"></div>')
        # DrivingOptionsFragment shows the note only for Router.Motorcycle.
        if note and tab["key"] == "motorcycle":
            parts.append(f'<p class="note">{html.escape(note)}</p>')
        pages_html.append(f'<section role="tabpanel" data-i="{i}"{"" if i == current else " hidden"}>{"".join(parts)}</section>')

    title = html.escape(strings["routing_options_title"])
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Lakbay · {title} ({'dark' if dark else 'light'})</title>
<style>
:root{{--primary:{t['primary']};--switchOn:{t['switchOn']};--onPrimary:{t['onPrimary']};--surface:{t['surface']};--onSurfaceVariant:{t['onSurfaceVariant']};
--outline:{t['outline']};--trackOff:{t['trackOff']};--bg:{t['appBackground']};--text:{t['text']};--text2:{t['textSecondary']};--icon:{t['iconTint']}}}
*{{box-sizing:border-box}} html,body{{margin:0;height:100%;background:var(--bg);color:var(--text);font:16px/1.25 Roboto,"Segoe UI",system-ui,sans-serif}}
.phone{{max-width:420px;margin:0 auto;min-height:100%;background:var(--bg);display:flex;flex-direction:column}}
.status{{height:24px;background:var(--primary)}}
.toolbar{{height:56px;background:var(--primary);color:{t['toolbarText']};display:flex;align-items:center;gap:4px;padding-right:16px}}
.toolbar .up{{width:56px;height:56px;display:grid;place-items:center}}
.toolbar h1{{margin:0;font-size:22px;font-weight:400}}
[role=tablist]{{display:flex;background:var(--surface);position:relative}}
[role=tab]{{flex:1;height:48px;border:0;background:none;display:grid;place-items:center;color:var(--onSurfaceVariant);cursor:pointer;position:relative}}
[role=tab][aria-selected=true]{{color:var(--primary)}}
[role=tab][aria-selected=true]::after{{content:"";position:absolute;left:50%;width:48px;transform:translateX(-50%);bottom:0;height:3px;background:var(--primary);border-radius:3px 3px 0 0}}
.mask{{width:48px;height:48px;background:currentColor;-webkit-mask:var(--icon) center/contain no-repeat;mask:var(--icon) center/contain no-repeat}}
.row{{display:flex;min-height:48px;padding:0 8px 0 16px}}
.row .icon{{width:24px;height:24px;margin:12px 24px 0 0;color:var(--icon);flex:none}}
.row .text{{flex:1;align-self:center;font-size:16px;color:var(--text)}}
input[role=switch]{{appearance:none;flex:none;width:52px;height:32px;margin:14px;border-radius:16px;background:var(--trackOff);
 border:2px solid var(--outline);position:relative;cursor:pointer;transition:background .15s}}
input[role=switch]::before{{content:"";position:absolute;width:16px;height:16px;border-radius:50%;background:var(--outline);top:6px;left:6px;transition:all .15s}}
input[role=switch]:checked{{background:var(--switchOn);border-color:var(--switchOn)}}
input[role=switch]:checked::before{{width:24px;height:24px;top:2px;left:22px;background:var(--onPrimary)}}
.note{{margin:0;padding:16px;color:var(--text2);font-size:14px}}
.caption{{font-size:12px;color:var(--text2);padding:12px 16px;margin-top:auto;border-top:1px solid color-mix(in srgb,var(--text2) 25%,transparent)}}
</style></head><body><div class="phone">
<div class="status"></div>
<div class="toolbar"><span class="up" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24"><path fill="currentColor" d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg></span><h1>{title}</h1></div>
<div role="tablist">{''.join(tabs_html)}</div>
{''.join(pages_html)}
<p class="caption">Drawn from Lakbay's current, uncommitted layout, string, colour and icon files, with English text and a fresh install's settings (all off). Not a screenshot of the running app; a phone shows this only after building these changes.</p>
</div>
<script>
const tabs=[...document.querySelectorAll('[role=tab]')], pages=[...document.querySelectorAll('[role=tabpanel]')];
tabs.forEach(t=>t.onclick=()=>{{tabs.forEach(x=>x.setAttribute('aria-selected',x===t));pages.forEach(p=>p.hidden=p.dataset.i!==t.dataset.i);}});
// Same rule as DrivingOptionsFragment / CyclingOptionsFragment: avoiding paved and unpaved roads is exclusive.
document.querySelectorAll('input[role=switch]').forEach(s=>s.onchange=()=>{{
  if(!s.checked)return;
  const page=s.closest('[role=tabpanel]'), id=s.dataset.id;
  const other=id.includes('dirty')?id.replace('dirty','paved'):id.includes('paved')?id.replace('paved','dirty'):null;
  if(other)page.querySelector(`[data-id="${{other}}"]`).checked=false;
}});
</script></body></html>""".encode("utf-8")


if __name__ == "__main__":
    import sys
    sys.stdout.buffer.write(render(dark="--dark" in sys.argv, mode=(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else "car")))
