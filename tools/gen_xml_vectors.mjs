// Refreshes tests/vectors/xml: each vector keeps its XML and gets the compiled form cairn-js writes for it, and
// the vectors of the rules below are written. cairn-lua is checked against the same files, and the compiled forms
// against the JSON schemas of the GMCP+ specification (give its folder as the argument of the check:
// python3 tools/check_vectors.py ../gmcp-plus). Review the diff when it changes: a vector IS the specification a
// port must meet.
//   node tools/gen_xml_vectors.mjs
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const rec = (p) => new Proxy(() => undefined, { get: (_, k) => rec(p + "." + String(k)), apply: () => ({ windows: [], console: null, heads: [], current: "main" }) });
globalThis.wpmu = { ui: { _raw: rec("raw") }, log: { error() {}, warn() {}, info() {} } };
const { layout: L } = await import("../dist/cairn.wpmu.js");
const dir = new URL("../tests/vectors/xml/", import.meta.url);
const HEAD = '<?xml version="1.0" encoding="UTF-8"?>\n';

const NEW = {
  "e25-transitions-states": [undefined, `<layout format="1" id="tr" version="1.0.0">
  <art src="art/frame.mudart"><transition ref="marker" on="show" ms="350" ease="outBack" to="y:410"/><state ref="logbtn" on="down" scale="0.96" ms="60"/><svg-part ref="edge" fill="@color.accent"/></art>
  <screen id="s">
    <vbox id="root">
      <transition ref="c_ship" id="first" on="show|change" ms="0" delay="40" loop="-1" yoyo="true" from="opacity:0,y:14" on-finish="done"/>
      <state ref="logbtn" on="hover" fill="#fff993"/>
      <animate ref="root" effect="blink" on="gmcp:Space.Event.Hit" for="400"/>
      <svg-part ref="lamp" stroke="{@Char.Status:colour}"/>
      <button id="logbtn" text="LOG"><on event="click" sound="ui.select"/></button>
    </vbox>
  </screen>
</layout>`],
  "e26-art-state-play": [undefined, `<layout format="1" id="as" version="1.0.0">
  <art src="art/frame.mudart"/>
  <screen id="s">
    <art-state name="damaged" when="{@Char.Status:condition}" when-in="hurt critical"/>
    <play animation="beacon" when="{@Char.Status:calling}"/>
  </screen>
</layout>`],
  "e27-map-filter": [undefined, `<layout format="1" id="mp" version="1.0.0"><screen id="s">
  <label text="{@Char.Status:mood|map:calm=@color.ok,*=@color.alert}"/>
  <label text="Mood {@Char.Status:mood|lower|map:calm=quiet}!"/>
  <label text="{@Char.Status:mood|map:broken}"/>
  <button id="b" text="x"><on event="click" cmd="a.b" args='{"row":"{@row:id}","t":"{$event.value.field}"}'/></button>
</screen></layout>`],
  "defs-filters-steps": ["defs", `<widget-defs format="1"><widget-def id="ex.lamps" fallback="list">
  <art src="art/lamps.mudart"/><prop name="rows"/><prop name="label"/>
  <part ref="caption" text="{@prop:label|upper|default:-}"/>
  <repeat ref="lamp" rows="{@prop:rows}" step-x="12.5" step-y="24">
    <part fill="{@row:state|map:ok=@color.ok,*=@color.warn}"/>
    <part ref="lamp-name" text="{@row:name}" opacity="{@row:name|bogus}"/>
    <on event="click" emit="select"/>
  </repeat>
  <hit ref="frame" key="f" hover-fill="@color.accent" down-scale="0.97"><on event="click" emit="click"/></hit>
</widget-def></widget-defs>`],
  "catalogue-styles": ["catalogue", `<widgets format="1">
  <widget id="health" name="Health" group="body" default="true" zone="top">
    <bar id="health" value="{@Char.Vitals:hp}" max="{@Char.Vitals:maxhp}" label="Health"/>
  </widget>
  <widget id="contacts" name="Contact list" default="false" places="room console:lookout" zone="right">
    <style id="table" name="Table"><table id="contacts" rows="{@Room.Contacts:contacts}" selectable="true"><column key="name" title="Name"/></table></style>
    <style id="radar" name="Radar" requires="graphical widgets"><radar id="contacts-radar" contacts="{@Room.Contacts:contacts}" fallback="list"/></style>
  </widget>
</widgets>`],
  "gmcp-full": ["gmcp", `<gmcp xmlns="http://waypointmu.net/gmcp-plus/1" format="1">
  <subscribe pkg="Char.Vitals"/>
  <listen name="Space.Event.*"/>
  <widgets file="widgets/catalogue.xml"/>
  <widget-defs file="widgets/defs.xml"/>
  <routes><route kind="ship" view="frame" region="chrome"/><route kind="console" id="ops" view="console" priority="2"/></routes>
  <views>
    <view name="console" reads="Char.Vitals Room.Contacts">
      <layout file="layouts/console-gui.layout.xml" requires="graphical layout widgets"/>
      <layout file="layouts/console-panels.xml" kind="widgets" requires="widgets"/>
      <layout file="layouts/console-alt.xml" audience="client" for="ExampleClient"/>
      <layout file="layouts/console-floor.xml" requires=""/>
    </view>
    <view name="frame"><layout id="frame" version="1.0.0"><screen id="f"><slot region="main"/></screen></layout></view>
  </views>
  <panels><panel id="vitals" title="Vitals" bind="Char.Vitals"/></panels>
</gmcp>`],
};

// Compiled files name `.mudart`.
const mudart = (xml) => xml.replace(/(<art\s+src=")([^"]*)\.svg(")/g, "$1$2.mudart$3");

const names = new Set(readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)));
for (const n of Object.keys(NEW)) names.add(n);
for (const name of [...names].sort()) {
  const file = new URL(name + ".json", dir);
  const v = NEW[name]
    ? { ...(NEW[name][0] ? { kind: NEW[name][0] } : {}), xml: HEAD + NEW[name][1] + "\n", name }
    : JSON.parse(readFileSync(file, "utf8"));
  const kind = v.kind || "parse";
  if (kind === "error") continue;
  if (kind === "loadSource") {
    // The compiled form wins over any XML beside it.
    if (v.compiled !== undefined && v.expectSource === "parsed") {
      v.expectSource = "compiled";
      if (v.expectId !== undefined) v.expectId = (typeof v.compiled === "string" ? JSON.parse(v.compiled) : v.compiled).id;
    }
  } else {
    v.xml = mudart(v.xml);
    const got = kind === "defs" ? L.parseWidgetDefsXML(v.xml) : kind === "catalogue" ? L.parseCatalogueXML(v.xml)
      : kind === "gmcp" ? L.parseGmcpXML(v.xml, { compiledNames: true }) : L.parseXML(v.xml);
    const source = v.expect ? v.expect.source : undefined;
    if (source !== undefined) got.source = source;
    else delete got.source;
    v.expect = JSON.parse(JSON.stringify(got));
  }
  writeFileSync(file, JSON.stringify(v, null, 1) + "\n");
}
console.log("xml vectors:", names.size);
