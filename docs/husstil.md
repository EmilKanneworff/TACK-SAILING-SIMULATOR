# Husstil fra skråfoto

`scripts/husstil.py` læser GeoDanmark-bygninger og skråfotos for et område og skriver
én JSON-fil nøglet på GeoDanmark `id_lokalid`: tagform, hældning, gavle, skorstene,
vinduesrækker, etager, tagfarve, vægfarve og tagmateriale. Hver værdi har `sikkerhed`
(0-1) og `kilde` (`data`, `aflæst fra foto`, `gættet`). Ingen billeder i filen.

    python3 -m venv venv && ./venv/bin/pip install numpy pillow rasterio
    ./venv/bin/python scripts/husstil.py --gpkg geodanmark.gpkg --bbox V,S,Ø,N --ud stil.json

Nøglen til Dataforsyningen læses fra `--noglefil` (uden for repoet). `--kontrol` gemmer
udsnit med omridset lagt på, kun til kontrol lokalt; de må aldrig i repoet.

Kilder: GeoDanmark og Skråfoto, Klimadatastyrelsen, CC BY 4.0. Spillet skal kreditere dem.

## Plan
Område → GeoDanmark (omrids, tagkant, gavlspidser) → BBR (materialer, etager, byggeår,
anvendelse; kræver API-nøgle, ikke bygget) → skråfoto (farver, tagform) → husbygger med
stilparametre. Håndbyggede huse fredes på id; en rettelsesfil pr. id vinder over alt
(begge ikke bygget).

## Kendte grænser (20 huse ved Faaborg havn, set efter med øjet)
- Tagform rigtig på 12 af 19. Flade, ensidige og sammensatte tage opdages ikke.
- Tagfarve rigtig/næsten på 18 af 19, vægfarve 16 af 19.
- Vinduesrækker og skorstene virker ikke; tagmateriale kan kun skelne rødt tegl.
