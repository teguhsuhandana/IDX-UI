import json, tempfile, unittest, zipfile
from pathlib import Path
from tools.parse_idx_xbrl_instance import parse_instance_bytes, extract

XML=b'''<?xml version="1.0"?>
<xbrli:xbrl xmlns:xbrli="http://www.xbrl.org/2003/instance" xmlns:iso4217="http://www.xbrl.org/2003/iso4217" xmlns:ex="https://example.test">
<xbrli:context id="FY"><xbrli:entity><xbrli:identifier scheme="https://www.idx.co.id">BBCA</xbrli:identifier></xbrli:entity><xbrli:period><xbrli:startDate>2024-01-01</xbrli:startDate><xbrli:endDate>2024-12-31</xbrli:endDate></xbrli:period></xbrli:context>
<xbrli:unit id="IDR"><xbrli:measure>iso4217:IDR</xbrli:measure></xbrli:unit>
<ex:Revenue contextRef="FY" unitRef="IDR" decimals="-6">123456789</ex:Revenue>
</xbrli:xbrl>'''
class XbrlParserTests(unittest.TestCase):
 def test_extracts_fact_context_and_unit(self):
  r=parse_instance_bytes(XML,"sample.xml")
  self.assertEqual(len(r["facts"]),1)
  f=r["facts"][0]
  self.assertEqual(f["concept"],"Revenue")
  self.assertEqual(f["value"],123456789.0)
  self.assertEqual(f["context"]["end"],"2024-12-31")
  self.assertEqual(f["unit"],["iso4217:IDR"])
 def test_zip_extraction_skips_non_xml_files(self):
  with tempfile.TemporaryDirectory() as td:
   p=Path(td)/"sample.zip"
   with zipfile.ZipFile(p,"w") as z:
    z.writestr("reports/instance.xml",XML)
    z.writestr("notes.txt","not xbrl")
   r=extract(p)
   self.assertEqual(len(r),1)
   self.assertEqual(len(r[0]["facts"]),1)
if __name__=="__main__": unittest.main()
