from pathlib import Path

p = Path("/home/frappe/.gitconfig")
lines = p.read_text().splitlines()
out = []
skip = False
for line in lines:
    if line.startswith('[url "'):
        skip = True
        continue
    if skip:
        if line.startswith("\t") or not line.strip():
            continue
        skip = False
    out.append(line)
p.write_text("\n".join(out) + "\n")
print(p.read_text())
