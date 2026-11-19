import json
d = open("data/nulls_multi.json", encoding="utf-8").read().replace("</", "<" + chr(92) + "/")
t = open("template.html", encoding="utf-8").read()
open("fia_null_map.html", "w", encoding="utf-8").write(t.replace("__DATA__", d))
print("fia_null_map.html written")
