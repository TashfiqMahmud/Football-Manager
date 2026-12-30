# Makes YFM-phone.html, one file that holds the whole game. Run: python3 build.py
import re
read = lambda n: open(n, encoding="utf-8").read()
page = read("index.html").replace('<link rel="stylesheet" href="style.css">', "<style>\n" + read("style.css") + "</style>")
page = re.sub(r'<script src="([a-z]+\.js)"></script>', lambda m: "<script>\n" + read(m[1]) + "</script>", page)
open("../YFM-phone.html", "w", encoding="utf-8").write(page)
