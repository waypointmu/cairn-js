#!/usr/bin/env python3
"""Generates tests/vectors/xml/*.json: layout XML and the compiled form the Go reference compiler
(waypointmu-studio, `studio-compile`) writes for it. The Go tool is the reference; run this only to refresh.

  python3 tools/gen_xml_vectors.py /path/to/waypointmu-studio

Edge-case XML lives in EDGE below (written to a scratch package and compiled); real layouts are taken from
the studio's example packages.
"""
import json, os, subprocess, sys, tempfile, shutil

here0 = os.path.dirname(os.path.abspath(__file__))
studio = sys.argv[1] if len(sys.argv) > 1 else os.path.join(here0, "..", "..", "waypointmu-studio")
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(here, "..", "tests", "vectors", "xml")
os.makedirs(out, exist_ok=True)

HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n'
EDGE = {
"e01-minimal": HEAD + '<layout format="1" id="a" version="1.0.0"><screen id="s"><label text="hi"/></screen></layout>\n',
"e02-entities-quotes": HEAD + """<layout format="1" id="ent" version="1.0.0">
  <screen id="s" title='Q &amp; A &lt;1&gt;'>
    <label text="a &quot;b&quot; &apos;c&apos; &#65;&#x42;" tip='say "hi"' note="x > y"/>
    <label text='it&apos;s' alt="&#x1F600; emoji"/>
  </screen>
</layout>
""",
"e03-comments-cdata-pi": HEAD + """<!-- before root -->
<?target data?>
<layout format="1" id="cm" version="1.0.0"><!-- one -->
  <screen id="s"><!-- two -->
    <label text="a"><![CDATA[ raw <b> & text ]]></label><!-- three -->
    <label text="b"/>
  </screen>
</layout>
<!-- after root -->
""",
"e04-spacing-selfclose": HEAD + """<layout   format = "1"
   id="sp"	version="1.0.0" >
  <screen id="s">
    <label text = "x" />
    <vbox
       gap="6"
    >
      <label text="y"></label>
    </vbox>
  </screen>
</layout>
""",
"e05-dotted-unknown": HEAD + """<layout format="1" id="dot" version="1.0.0">
  <screen id="s">
    <fspace.bar-list id="shields" rows="{@Space.Shields:facings}" label="Shield facings" fallback="list" unknown-attr="zz">
      <weird-element a="1"><inner/></weird-element>
      <column key="name" title="NAME"/>
      <column key="pct" title="PCT"/>
      <on event="select" set="UI:cid" to="{$event.key}"/>
    </fspace.bar-list>
    <lcars.nav id="nav" anchor="nav" views="{@Nav:views}"/>
  </screen>
</layout>
""",
"e06-bindings": HEAD + """<layout format="1" id="bind" version="1.0.0">
  <screen id="s">
    <label id="a" text="{@Space.Ship.Status:name}"/>
    <label id="b" text="{@Space.Nav:warp.factor}" max="{@UI:}" x="{@UI:cid}extra"/>
    <label id="c" text="{fn:shipName}" y="{fn:bad name}" z="{fn:$ok_1}"/>
    <label id="d" text="{$event.value.yaw}" e="{$event.}" f="{$event.a-b}"/>
    <label id="e" text="@color.accent" g="@x" h="@ x" i="@a:b" j="@" k="@color.a:b" l="@color.has space"/>
    <label id="f" text="  {@UI:cid}  " m=" literal " n="{@:p}" o="{@a}" p="{@a:b:c}" q="{}" r="{ }"/>
    <label id="g" text="" s="1.5" t="true"/>
  </screen>
</layout>
""",
"e07-actions-args": HEAD + """<layout format="1" id="act" version="1.0.0">
  <screen id="s">
    <button id="lock" text="LOCK">
      <on event="click" cmd="target.lock" args='{"cid":"{@UI:cid}","n":3,"f":1.5,"b":true,"z":null,"arr":["{$event.key}","x",{"deep":"{fn:f}"}],"tok":"@color.accent","lit":"plain"}'/>
      <on event="click" cmd="helm.stick" args='{"yaw":"{$event.value.yaw}"}'/>
      <on event="select" cmd="x" args="{fn:lockArgs}"/>
      <on event="click" set="UI:tab_command" to="ops"/>
      <on event="click" set="UI:cid" to="{$event.key}"/>
      <on event="click" show="{$event.key}"/>
      <on event="click" show="tactical"/>
      <on event="click" emit="select"/>
      <on event="bad" cmd="y" args="{not json"/>
      <on event="empty" cmd="z" args="   "/>
      <on event="scalar" cmd="w" args="42"/>
      <on event="str" cmd="v" args='"{@UI:cid}"'/>
      <on/>
    </button>
  </screen>
</layout>
""",
"e08-palettes-tokens": HEAD + """<layout format="1" id="pal" version="1.0.0">
  <tokens><token name="radius" value="22"/><token name="font.body" value="Antonio"/></tokens>
  <tokens><token name="stroke" value="2"/><token value="noname"/></tokens>
  <palettes by="{@Space.Ship.Status:alert}" default="green">
    <palette for="green"><token name="color.accent" value="#ff9900"/><token name="color.alert" value="#ff2a1f" edge="true"/></palette>
    <palette for="red"><token name="color.accent" value="#ff2a1f"/><token name="color.warn" value="#f00" edge="true"/><token name="color.alert" value="#f00" edge="true"/></palette>
    <palette><token name="x" value="y"/></palette>
    <palette for="green"><token name="color.accent" value="#00ff00"/></palette>
  </palettes>
  <screen id="s"><label text="p"/></screen>
</layout>
""",
"e08b-palettes-literal-by": HEAD + """<layout format="1" id="pal2" version="1.0.0">
  <palettes by="alert" default="x"/>
  <screen id="s"><label text="p"/></screen>
</layout>
""",
"e09-art-parts-hits-animate": HEAD + """<layout format="1" id="art" version="1.0.0">
  <art src="art/one.svg"/>
  <art src="art/frame.svg"/>
  <animate ref="root_effect" effect="blink" when="{@Space.Ship.Status:alert}" period="250"/>
  <screen id="s" title="T">
    <svg-part ref="chrome_a" fill="@color.chromeA"/>
    <svg-part ref="alert_edge" stroke="@color.alert"/>
    <svg-part ref="plain" fill="#ff0000" stroke="none"/>
    <svg-part ref="nothing"/>
    <animate ref="alert_edge" effect="pulse" when="{fn:onAlert}" period="1000"/>
    <animate ref="a2" effect="sweep"/>
    <animate ref="a3" effect="scan" period="abc"/>
    <animate ref="a4" effect="shimmer" period="+5"/>
    <animate ref="a5" effect="flicker" period=" 5"/>
    <hit ref="alert_pill" accessible-name="Alert level"><on event="click" cmd="alert.cycle"/></hit>
    <hit ref="log_btn" key="l" value="log" hover-fill="@color.accent2" down-scale="0.97"><on event="click" set="UI:log" to="true"/></hit>
    <hit ref="bare"/>
    <label anchor="t1" text="{@Chrome:ship}"/>
  </screen>
</layout>
""",
"e10-slot-textport-none": HEAD + """<layout format="1" id="chrome" version="2.0.0">
  <screen id="chrome" title="Bridge" textport="none">
    <slot region="main" anchor="main"/>
    <textport id="text" anchor="text"/>
  </screen>
</layout>
""",
"e11-empty-screen": HEAD + """<layout format="1" id="empty" version="1.0.0"><screen id="s"/></layout>
""",
"e12-no-screen": HEAD + """<layout format="1" id="noscreen" version="1.0.0"/>
""",
"e13-unicode": HEAD + """<layout format="1" id="uni" version="1.0.0">
  <screen id="s" title="Brücke – 艦橋">
    <label id="ü" text="Größe: 300 µs — ünïcödé 日本語 😀"/>
    <label text="&#x65E5;&#x672C;"/>
  </screen>
</layout>
""",
"e14-deep": HEAD + '<layout format="1" id="deep" version="1.0.0"><screen id="s">' + '<vbox>' * 30 + '<label text="bottom"/>' + '</vbox>' * 30 + '</screen></layout>\n',
"e15-text-ignored": HEAD + """<layout format="1" id="txt" version="1.0.0">
  <screen id="s">
    <label>text content is not a property</label>
    <vbox>mixed <label text="a"/> content <label text="b"/> here</vbox>
  </screen>
</layout>
""",
"e16-skipped-at-node-level": HEAD + """<layout format="1" id="skip" version="1.0.0">
  <screen id="s">
    <vbox id="v">
      <transition ref="v" on="show" ms="100"/>
      <state ref="v" on="hover" fill="#fff"/>
      <animate ref="v" effect="pulse"/>
      <panels><panel/></panels>
      <svg-part ref="v" fill="#000"/>
      <art src="x.svg"/>
      <tokens><token name="a" value="b"/></tokens>
      <hit ref="inner"><on event="click" cmd="c"/></hit>
      <label text="kept"/>
    </vbox>
  </screen>
</layout>
""",
"e17-two-screens": HEAD + """<layout format="1" id="two" version="1.0.0">
  <screen id="one"><label text="1"/></screen>
  <screen id="two" title="Second"><label text="2"/></screen>
</layout>
""",
"e18-props-empty-and-ids": HEAD + """<layout format="1" id="pr" version="1.0.0">
  <screen id="s">
    <label id="" anchor="" text=""/>
    <label id="x" anchor="y"/>
    <table id="t" rows="{@Mission.Offers:offers}" selectable="true"><column key="" title=""/></table>
  </screen>
</layout>
""",
"e20-filters-each": HEAD + """<layout format="1" id="flt" version="1.0.0">
  <screen id="s">
    <label text="{@Space.Ship.Status:name|upper}"/>
    <label text="{@Space.Ship.Status:name|lower}"/>
    <label text="{@Space.Ship.Status:power_pct|%d}"/>
    <label text="{@Space.Ship.Status:hull.cur|%.1f}"/>
    <label text="{@Space.Ship.Status:hull.cur|%.0f}"/>
    <label text="{@Space.Ship.Status:hull.cur|%.6f}"/>
    <label text="{@Space.Power:pools.total_w|si:W}"/>
    <label text="{@Space.Power:pools.dist|si:km}"/>
    <label text="{@Space.Ship.Status:core|default:none}"/>
    <label text="{@Space.Ship.Status:x|%.1f|upper}"/>
    <label text="  {@Space.Ship.Status:name|upper}  "/>
  </screen>
</layout>
""",
"e21-templates-mixed": HEAD + """<layout format="1" id="tpl" version="1.0.0">
  <screen id="s">
    <label text="SHLD {@Space.Ship.Status:shields_pct|%d|default:-}%"/>
    <label text="HULL {@Space.Ship.Status:hull.cur|%d}/{@Space.Ship.Status:hull.max|%d}"/>
    <label text="{@Nav:active.title|upper} VIEW"/>
    <label text="{@A:x}{@B:y}"/>
    <label text="{@A:x} {@B:y|upper}"/>
    <label text="it's {@A:x|default:a 'b' \\ c} ok"/>
    <label text="{@Space.Power:pools.total_w|si:W}"/>
    <label title="{@Nav:active.name}" text="  lead {@A:x}"/>
  </screen>
</layout>
""",
"e22-templates-stay-literal": HEAD + """<layout format="1" id="lit" version="1.0.0">
  <screen id="s">
    <label text="{@A:x|shout}"/>
    <label text="before {@A:x|upper} {@B:y|%.7f} after"/>
    <label text="{@A:x|}"/>
    <label text="{@A:x|si:}"/>
    <label text="{@A:x|si:toolongunit}"/>
    <label text="{@A:x|%.2f"/>
    <label text="{@nocolon} and {@A:x|upper}"/>
    <label text="{@:x} {@A:x|upper}"/>
    <label text="{@foo}"/>
    <label text="{@A:b}} tail"/>
    <label text="{braces} only"/>
    <label text="{@A:x|default:}"/>
    <label text="{@A:x|default:a|b}"/>
    <label text="{@a|b:c}"/>
  </screen>
</layout>
""",
"e23-templates-in-actions": HEAD + """<layout format="1" id="act" version="1.0.0">
  <screen id="s">
    <button id="b" label="go {@Nav:active.title|upper}">
      <on event="click" cmd="goto" args='{"where":"{@Nav:active.name}","label":"View {@Nav:active.title|upper}!","n":"{@Space.Ship.Status:hull.cur|%d}","list":["{@A:x|lower}","plain"],"deep":{"k":"{@A:x}"}}'/>
      <on event="click" set="UI:status" to="SHLD {@Space.Ship.Status:shields_pct|%d}%"/>
      <on event="click" show="{@Nav:active.name|lower}"/>
      <on event="click" cmd="plain" args="{@A:x|upper}"/>
      <on event="click" cmd="whole" args="{@A:x}"/>
      <on event="click" cmd="fn" args="{fn:make}"/>
    </button>
  </screen>
</layout>
""",
"e24-when-in": HEAD + """<layout format="1" id="wi" version="1.0.0">
  <art src="art/a.svg"/>
  <animate ref="alert_edge" effect="pulse" when="{@Space.Ship.Status:alert}" when-in="yellow red" period="1000"/>
  <animate ref="one" effect="glow" when="{@Space.Ship.Status:alert}" when-in="  Red  "/>
  <animate ref="empty" effect="glow" when="{@Space.Ship.Status:alert}" when-in=""/>
  <animate ref="plain" effect="glow" when="{@Space.Ship.Status:alarm}"/>
  <animate ref="nowhen" effect="glow" when-in="a b"/>
  <animate ref="multi" effect="glow" when="{@S:a}" when-in="a&#9;b&#10;c  d"/>
  <screen id="s">
    <art id="a" src="art/a.svg"><animate ref="inner" effect="spin" when="{@Space.Ship.Status:alert}" when-in="green"/></art>
  </screen>
</layout>
""",
"e19-no-version-no-id": HEAD + """<layout format="1"><screen><label text="x"/></screen></layout>
""",
}

def compile_edge():
    tmp = tempfile.mkdtemp(prefix="cairn-xml-")
    os.makedirs(os.path.join(tmp, "layouts"))
    views = []
    for name, xml in EDGE.items():
        with open(os.path.join(tmp, "layouts", name + ".layout.xml"), "w", encoding="utf-8") as f:
            f.write(xml)
        views.append('<view name="%s"><layout file="layouts/%s.layout.xml" requires=""/></view>' % (name.replace(".", "-"), name))
    with open(os.path.join(tmp, "package.xml"), "w") as f:
        f.write('<?xml version="1.0"?>\n<package id="edge" version="1.0.0" format="1" scope="world"><title>edge</title><views>%s</views></package>\n' % "".join(views))
    res = os.path.join(tmp, "out")
    subprocess.run(["go", "run", "./cmd/studio-compile", tmp, res], cwd=studio, check=True, env=dict(os.environ, GOWORK="off"))
    return tmp, res

def write(name, xml, expect):
    with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
        json.dump({"name": name, "xml": xml, "expect": expect}, f, ensure_ascii=False, indent=1)
        f.write("\n")

tmp, res = compile_edge()
for name, xml in EDGE.items():
    with open(os.path.join(res, name + ".layout.json"), encoding="utf-8") as f:
        write(name, xml, json.load(f))

# real layouts
REAL = [("examples/skin-lcars-tng", ["chrome", "chrome-cell", "chrome-floor"], "skin-"),
        ("examples/federation-bridge", ["tactical", "comms", "comms-cell", "tactical-floor"], "bridge-")]
for pkg, names, prefix in REAL:
    r = tempfile.mkdtemp(prefix="cairn-real-")
    subprocess.run(["go", "run", "./cmd/studio-compile", os.path.join(studio, pkg), r], cwd=studio, check=True, env=dict(os.environ, GOWORK="off"))
    for n in names:
        with open(os.path.join(studio, pkg, "layouts", n + ".layout.xml"), encoding="utf-8") as f:
            xml = f.read()
        with open(os.path.join(r, n + ".layout.json"), encoding="utf-8") as f:
            write("real-" + prefix + n, xml, json.load(f))
    shutil.rmtree(r)
shutil.rmtree(tmp)

# ---- widget definitions: real files and edge cases, compiled by the Go reference ----
DEFS_EDGE = HEAD + """<widget-defs format="1">
  <widget-def id="z.last" fallback="list table"><art src="art/z.svg"/></widget-def>
  <widget-def id="a.first" fallback="gauge">
    <art src="art/a.svg"/><art src="art/ignored.svg"/>
    <prop name="value" default="0"/> <prop name="label"/> <prop name="max" default="100"/>
    <part ref="needle" rotate="{fn:angle}" fill="@color.accent" stroke="#f00"/>
    <part ref="caption" text="{@prop:label}" opacity="{@row:alpha}" x="{@row:$key}" y="{@Space.Nav:y}" visible="{$event.v}"/>
    <part text="no ref"/>
    <repeat ref="dot" rows="{@prop:contacts}">
      <part x="{fn:dotX}" y="{fn:dotY}"/>
      <part ref="dot-name" text="{@row:name}" fill="@color.dim"/>
      <on event="click" emit="select"/>
      <on event="click" cmd="x" args='{"cid":"{@row:cid}"}'/>
      <weird/>
    </repeat>
    <repeat ref="bare" rows=""/>
    <hit ref="zone" value="hull" key="h" hover-fill="@color.accent" down-scale="0.9" accessible-name="Hull"><on event="click" emit="click"/></hit>
    <hit ref="plain"/>
    <unknown/>
  </widget-def>
  <widget-def id="d.dup" fallback="x"><art src="art/dup1.svg"/><prop name="one"/></widget-def>
  <widget-def id="d.dup" fallback="y"><art src="art/dup2.svg"/></widget-def>
  <widget-def id="m.noart"><prop name="p" default=""/></widget-def>
  <other-element/>
</widget-defs>
"""
def compile_defs(xml, tag):
    tmp = tempfile.mkdtemp(prefix="cairn-defs-")
    os.makedirs(os.path.join(tmp, "layouts")); os.makedirs(os.path.join(tmp, "widgets"))
    with open(os.path.join(tmp, "layouts", "l.layout.xml"), "w") as f:
        f.write(HEAD + '<layout format="1" id="l" version="1.0.0"><screen id="s"><label text="x"/></screen></layout>\n')
    with open(os.path.join(tmp, "widgets", "defs.xml"), "w", encoding="utf-8") as f: f.write(xml)
    with open(os.path.join(tmp, "package.xml"), "w") as f:
        f.write('<?xml version="1.0"?>\n<package id="d" version="1.0.0" format="1" scope="world"><title>d</title><widget-defs file="widgets/defs.xml"/><views><view name="v"><layout file="layouts/l.layout.xml" requires=""/></view></views></package>\n')
    res = os.path.join(tmp, "out")
    subprocess.run(["go", "run", "./cmd/studio-compile", tmp, res], cwd=studio, check=True, env=dict(os.environ, GOWORK="off"))
    for root, _, fs in os.walk(res):
        for fn in fs:
            if fn.startswith("defs") and fn.endswith(".json"):
                return json.load(open(os.path.join(root, fn), encoding="utf-8"))
    raise SystemExit("no defs output")

def write_defs(name, xml, expect):
    with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
        json.dump({"name": name, "kind": "defs", "xml": xml, "expect": expect}, f, ensure_ascii=False, indent=1); f.write("\n")

write_defs("defs-edge", DEFS_EDGE, compile_defs(DEFS_EDGE, "edge"))
for pkg, prefix in [("examples/skin-lcars-tng", "skin"), ("examples/federation-bridge", "bridge")]:
    x = open(os.path.join(studio, pkg, "widgets", "defs.xml"), encoding="utf-8").read()
    write_defs("defs-real-" + prefix, x, compile_defs(x, prefix))

# ---- loadSource and error vectors (hand written; no Go needed) ----
def fnv1a(s):
    h = 2166136261
    for b in s.encode("utf-8"):
        h = ((h ^ b) * 16777619) & 0xffffffff
    return "%08x" % h
def put(name, **kw):
    kw["name"] = name
    with open(os.path.join(out, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(kw, f, ensure_ascii=False, indent=1); f.write("\n")
def tiny(id_, fnv="", text="x"):
    c = {"format": 1, "kind": "layout", "id": id_, "version": "1.0.0", "source": "", "screens": [{"id": "s", "root": [{"w": "label", "props": {"text": text}}]}]}
    if fnv: c["sourceFnv"] = fnv
    return c
X = HEAD + '<layout format="1" id="from-xml" version="1.0.0"><screen id="s"><label text="x"/></screen></layout>\n'
put("ls01-compiled-current", kind="loadSource", xml=X, compiled=tiny("from-compiled", fnv1a(X)), expectSource="compiled", expectId="from-compiled")
put("ls02-compiled-stale", kind="loadSource", xml=X, compiled=tiny("from-compiled", fnv1a(X + " ")), expectSource="parsed", expectId="from-xml")
put("ls03-compiled-only", kind="loadSource", compiled=tiny("only-compiled"), expectSource="compiled", expectId="only-compiled")
put("ls04-xml-only", kind="loadSource", xml=X, expectSource="parsed", expectId="from-xml")
put("ls05-compiled-without-hash", kind="loadSource", xml=X, compiled=tiny("from-compiled"), expectSource="parsed", expectId="from-xml")
put("ls06-compiled-as-json-text", kind="loadSource", compiled=json.dumps(tiny("json-text")), expectSource="compiled", expectId="json-text")
put("err01-root-not-layout", kind="error", xml="<foo/>", expectError={"code": "BAD_LAYOUT"})
put("err02-malformed", kind="error", xml='<layout id="a">\n  <screen>\n </layout>', expectError={"code": "BAD_XML", "line": 3, "col": 2})
put("err03-doctype", kind="error", xml="<!DOCTYPE layout><layout/>", expectError={"code": "BAD_XML", "line": 1, "col": 1})
put("err04-empty", kind="error", xml="", expectError={"code": "BAD_XML", "line": 1, "col": 1})
print("wrote", len(os.listdir(out)), "vectors to", out)
