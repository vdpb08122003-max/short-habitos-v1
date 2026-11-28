import sys, urllib.parse, urllib.request, json, os

query = sys.argv[1]
destino = sys.argv[2] if len(sys.argv) > 2 else "public/openverse"
os.makedirs(destino, exist_ok=True)

url = f"https://api.openverse.org/v1/images/?q={urllib.parse.quote(query)}&page_size=8"
headers = {
    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
    "Referer": "https://openverse.org/"
}

req = urllib.request.Request(url, headers=headers)
with urllib.request.urlopen(req, timeout=20) as resp:
    data = json.loads(resp.read().decode("utf-8"))

descargadas = 0
for idx, item in enumerate(data.get("results", []), start=1):
    candidatos = [u for u in [item.get("url"), item.get("thumbnail")] if u]
    for img_url in candidatos:
        ext = os.path.splitext(urllib.parse.urlparse(img_url).path)[1].lower()
        if ext not in [".jpg", ".jpeg", ".png", ".webp"]:
            ext = ".jpg"
        out_path = os.path.join(destino, f"{query.replace(' ', '_')}_{idx}{ext}")
        try:
            img_req = urllib.request.Request(img_url, headers=headers)
            with urllib.request.urlopen(img_req, timeout=20) as img_resp, open(out_path, "wb") as f:
                f.write(img_resp.read())
            if os.path.getsize(out_path) > 1024:
                print(f"OK: {out_path} | Licencia: {item.get('license')} | Autor: {item.get('creator')}")
                descargadas += 1
                break
            os.remove(out_path)
        except Exception:
            if os.path.exists(out_path):
                os.remove(out_path)

print(f"Total descargadas: {descargadas}")
