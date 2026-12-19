import io
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import console
import store
from test_shop import Memory


class ImportTests(unittest.TestCase):
    def test_sqlite(self):
        db = Memory()
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder)/"shop.sqlite"
            conn = sqlite3.connect(path)
            conn.execute("CREATE TABLE flowers(id,name,details,category,price,image,active)")
            conn.execute("INSERT INTO flowers VALUES(1,'Гүл','Шоқ','Раушан',900,0,1)")
            conn.execute("CREATE TABLE orders(id,items,method,day,slot,status,paidDay,created)")
            conn.execute("INSERT INTO orders VALUES(?,?,?,?,?,?,?,?)",
                         ("a"*32,json.dumps([dict(Flower=store.samples[0],Count=2)]),
                          "Жеткізу",store.today(),"Түсте","new",None,"2026-12-19 12:00:00"))
            conn.commit()
            conn.close()
            self.assertEqual(store.migrate(db,path),(1,1))
            self.assertEqual(store.migrate(db,path),(0,0))
            self.assertEqual(db.rows("orders")[0]["Total"],49000)

    def test_console(self):
        db = Memory()
        db.data.update(stems={},sales={})
        console.load(db)
        with patch("builtins.input",side_effect=["8","1","2","2","9","0"]), patch("sys.stdout",new_callable=io.StringIO) as out:
            console.run(db)
            self.assertIn("Күндік түсім 1600",out.getvalue())

