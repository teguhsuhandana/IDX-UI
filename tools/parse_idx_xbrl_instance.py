"""Extract raw facts and contexts from IDX XBRL instance XML or ZIP without guessing taxonomy mappings."""
from __future__ import annotations
import argparse, json, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

XBRLI="http://www.xbrl.org/2003/instance"
IX="http://www.xbrl.org/2013/inlineXBRL"
XML="http://www.w3.org/XML/1998/namespace"

def local(tag: str) -> str:
    return tag.rsplit("}",1)[-1]

def parse_instance_bytes(data: bytes, source_name: str) -> dict:
    root=ET.fromstring(data)
    contexts={}
    units={}
    for node in root.iter():
        name=local(node.tag)
        if name=="context":
            entity=node.find(f"{{{XBRLI}}}entity")
            ident=entity.find(f"{{{XBRLI}}}identifier") if entity is not None else None
            period=node.find(f"{{{XBRLI}}}period")
            instant=period.find(f"{{{XBRLI}}}instant") if period is not None else None
            start=period.find(f"{{{XBRLI}}}startDate") if period is not None else None
            end=period.find(f"{{{XBRLI}}}endDate") if period is not None else None
            dimensions=[]
            for member in node.iter():
                if member.attrib.get("dimension"):
                    dimensions.append({"dimension":member.attrib["dimension"],"member":(member.text or "").strip(),"kind":local(member.tag)})
            contexts[node.attrib.get("id","")]={
                "entity_scheme":ident.attrib.get("scheme") if ident is not None else None,
                "entity_identifier":(ident.text or "").strip() if ident is not None else None,
                "instant":(instant.text or "").strip() if instant is not None else None,
                "start":(start.text or "").strip() if start is not None else None,
                "end":(end.text or "").strip() if end is not None else None,
                "dimensions":dimensions
            }
        elif name=="unit":
            measures=[(x.text or "").strip() for x in node.iter() if local(x.tag)=="measure"]
            units[node.attrib.get("id","")]=measures
    facts=[]
    for node in root.iter():
        tag=local(node.tag)
        is_inline=tag in {"nonFraction","nonNumeric"}
        is_instance_fact=node.attrib.get("contextRef") is not None
        if not (is_inline or is_instance_fact):
            continue
        if tag in {"context","unit","identifier","period","measure"}:
            continue
        concept=node.attrib.get("name") if is_inline else node.tag[1:] if node.tag.startswith("{") else node.tag
        context_ref=node.attrib.get("contextRef")
        text="".join(node.itertext()).strip()
        if is_inline:
            text="".join(text.split())
            scale=int(node.attrib.get("scale","0") or 0)
            sign=-1 if node.attrib.get("sign")=="-" else 1
            try:
                value=float(text.replace(",",""))*(10**scale)*sign if tag=="nonFraction" else text
            except ValueError:
                value=None
        else:
            try:
                value=float(text.replace(",","")) if node.attrib.get("unitRef") else text
            except ValueError:
                value=None
        facts.append({
            "concept":concept,"context_ref":context_ref,"context":contexts.get(context_ref),
            "unit_ref":node.attrib.get("unitRef"),"unit":units.get(node.attrib.get("unitRef","")),
            "decimals":node.attrib.get("decimals"),"precision":node.attrib.get("precision"),
            "value":value,"raw_value":text,"source_file":source_name,
            "language":node.attrib.get(f"{{{XML}}}lang")
        })
    return {"source_file":source_name,"contexts":contexts,"units":units,"facts":facts}

def extract(path: Path) -> list[dict]:
    if zipfile.is_zipfile(path):
        results=[]
        with zipfile.ZipFile(path) as zf:
            for info in zf.infolist():
                if info.filename.lower().endswith((".xml",".xhtml",".html")) and not info.is_dir():
                    data=zf.read(info)
                    try:
                        parsed=parse_instance_bytes(data,info.filename)
                    except ET.ParseError:
                        continue
                    if parsed["facts"]:
                        results.append(parsed)
        return results
    return [parse_instance_bytes(path.read_bytes(),path.name)]

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("input",type=Path)
    parser.add_argument("--output",type=Path)
    args=parser.parse_args()
    result=extract(args.input)
    payload={"files":result,"fact_count":sum(len(x["facts"]) for x in result),"context_count":sum(len(x["contexts"]) for x in result)}
    rendered=json.dumps(payload,ensure_ascii=False,indent=2)
    if args.output: args.output.write_text(rendered,encoding="utf-8")
    else: print(rendered)

if __name__=="__main__": main()
