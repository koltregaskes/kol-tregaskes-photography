import importlib.util
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
SPEC = importlib.util.spec_from_file_location("article_queue", ROOT / "scripts/article-queue.py")
QUEUE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(QUEUE)


class ArticlePagesTest(unittest.TestCase):
    def test_populated_pages_copy_is_repeatable_and_discoverable(self):
        config = QUEUE.load(ROOT / ".github/article-queue.json")
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            queue = root / "queue"
            destination = root / "output"
            destination.mkdir()
            for file in ("blog.html", "sitemap.xml", "rss.xml"):
                shutil.copyfile(ROOT / file, destination / file)
            item = {
                "slug": "fixture",
                "site": config["site"],
                "status": "published",
                "published_at": "2026-12-04T08:30:00+00:00",
                "published_path": "articles/fixture.html",
                "publish_at": "2026-12-04T08:00:00+00:00",
                "title": "Fixture <article>",
                "summary": "Fixture & test",
                "body": "Fixture body.",
                "sources": ["https://example.org/"],
            }
            QUEUE.write(queue / "items/fixture.json", json.dumps(item))
            QUEUE.write(queue / "items/draft.json", json.dumps({"status": "draft", "title": "Private draft"}))
            QUEUE.published_index(root, config, [item])
            QUEUE.write(root / item["published_path"], QUEUE.article_html(item, config, "2026-12-04", "fixture.html"))

            QUEUE.copy_public(root, queue, config, destination)
            first = {file: (destination / file).read_bytes() for file in ("blog.html", "rss.xml", "sitemap.xml")}
            QUEUE.copy_public(root, queue, config, destination)
            self.assertEqual(first, {file: (destination / file).read_bytes() for file in first})
            self.assertEqual((destination / "blog.html").read_text().count("data-article-index"), 1)
            self.assertIn('<time datetime="2026-12-04">4 December 2026</time>', (destination / item["published_path"]).read_text())
            canonical = config["url"] + item["published_path"]
            sitemap = ET.parse(destination / "sitemap.xml")
            self.assertEqual([url.text for url in sitemap.findall(".//{*}loc")].count(canonical), 1)
            rss = ET.parse(destination / "rss.xml")
            self.assertEqual(rss.findtext(".//item/guid"), canonical)
            self.assertEqual(rss.findtext(".//item/description"), item["summary"])
            self.assertFalse((destination / "articles/draft.html").exists())

            (destination / item["published_path"]).write_text("Changed copy")
            with self.assertRaisesRegex(ValueError, "differs"):
                QUEUE.copy_public(root, queue, config, destination)
