import unittest
from ep3 import FIELDS, model, read_rows

def fixture():
    row = ["1","M",20,"20-24",2021,"1","Universidad","Institución de prueba","Acreditada","2021-2025",4,"Informática","Licencia","Regular","Presencial","Diurna","Regular","Pregrado","Profesional","Tecnología",8,1,9,100000,2000000,"Biobío","Concepción","Concepción"]
    return dict(zip(FIELDS,row))

class ModelTests(unittest.TestCase):
    def test_grouping_and_references(self):
        a=fixture()
        b=dict(a,id_fuente="2",valor_arancel=3000000)
        docs=model([a,b])
        self.assertEqual([len(x) for x in docs.values()],[1,1,1,2])
        offer=next(iter(docs["ofertas_academicas"].values()))
        self.assertEqual(len(offer["planes"]),2)
        self.assertEqual({r["plan_id"] for r in docs["matriculas_historicas"].values()},{p["_id"] for p in offer["planes"]})
    def test_duplicate(self):
        with self.assertRaises(ValueError):
            model([fixture(),fixture()])
    def test_invalid_cost(self):
        with self.assertRaises(ValueError):
            model([dict(fixture(),valor_arancel=-1)])
    def test_header(self):
        self.assertEqual(len(list(read_rows(iter([FIELDS,list(fixture().values())])))),1)

if __name__=="__main__":
    unittest.main()
