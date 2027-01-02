# State of Global Enforcement: 2026 Q4 Data Study (DRAFT)

Pack generated 2027-01-02 from the live database. Window 2026-10-01 to 2026-12-31.

Independent SQL cross-check:
- current: js=1307/894/89347934.31 sql=1307/894/89347934.31 MATCH
- yoy: js=1414/1001/98257593.15 sql=1414/1001/98257593.15 MATCH
- qoq: js=1663/1220/131825649.87 sql=1663/1220/131825649.87 MATCH

## Headline

| Measure | This quarter | Previous quarter | Same quarter last year |
| --- | --- | --- | --- |
| Distinct actions | 1,307 | 1,663 | 1,414 |
| Verified penalties | 894 | 1,220 | 1,001 |
| Verified value | £89,347,934.31 | £131,825,649.87 | £98,257,593.15 |

Change vs previous quarter: actions -21.4%, penalties -26.7%, value -32.2%. Change vs same quarter last year: actions -7.6%, penalties -10.7%, value -9.1%.

## Ten largest verified penalties

| Date | Regulator | Respondent | GBP | Original |
| --- | --- | --- | --- | --- |
| 2026-10-12 | CMA | Wayfair | £4,800,000.00 | GBP 4,800,000 |
| 2026-10-15 | ACPR | GIAG | £4,250,000.00 | EUR 5,000,000 |
| 2026-10-07 | SPK | ALLBATROSS PORTFÖY YÖNETİMİ ANONİM ŞİRKETİ | £3,899,291.10 | TRY 194,964,555.08 |
| 2026-12-14 | CVM | SEFER INVESTIMENTOS DISTRIBUIDORA DE TÍTULOS E VALORES MOBILIÁRIOS LTDA. | £3,542,000.00 | BRL 25,300,000 |
| 2026-12-22 | CVM | LAEP INVESTMENTS LTD | £2,888,139.33 | BRL 20,629,566.67 |
| 2026-12-23 | CVM | MARCUS ALBERTO ELIAS | £2,856,039.81 | BRL 20,400,284.35 |
| 2026-11-18 | CVM | DANIEL BUENO VORCARO | £2,800,000.00 | BRL 20,000,000 |
| 2026-12-14 | CVM | BENJAMIM BOTELHO DE ALMEIDA | £2,800,000.00 | BRL 20,000,000 |
| 2026-11-18 | CVM | MILO INVESTIMENTOS S.A. | £2,800,000.00 | BRL 20,000,000 |
| 2026-11-18 | CVM | HENRIQUE MOURA VORCARO | £2,800,000.00 | BRL 20,000,000 |

## Regulators by actions

| Regulator | Actions | Penalties | Value |
| --- | --- | --- | --- |
| BCB | 382 | 335 | £1,064,364.00 |
| CNBV | 289 | 266 | £5,080,904.87 |
| FSS | 98 | 41 | £5,165,967.00 |
| CVM | 59 | 53 | £40,200,189.67 |
| BaFin | 39 | 14 | £2,318,375.00 |
| SPK | 35 | 22 | £5,750,188.00 |
| FSCA | 34 | 11 | £1,219,093.00 |
| ASIC | 33 | 7 | £706,860.00 |
| FCA | 29 | 1 | £781,000.00 |
| FINRA | 25 | 15 | £670,251.66 |

## Themes (tags overlap)

- SUPERVISORY_SANCTION: 900
- MONETARY_PENALTY: 719
- DISCLOSURE: 172
- SYSTEMS_AND_CONTROLS: 71
- PRUDENTIAL: 68
- LICENSING: 56
- CONDUCT: 49
- ACCOUNTING: 44

## Needs an editor before publishing

- 115 current-quarter records were excluded. Unattested amounts of GBP 1m or more must be checked against the official notice and added to docs/data-packs/attestations.json (attested or rejected):
  - 삼성증권(주) (FSS) £4,761,780.00: FSS disclosure has several monetary components; stored amount is not one fine
  - Bank of America, N.A. (FINCEN) £351,000,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Deutsche Bank Aktiengesellschaft (BaFin) £6,800,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Unnamed bank (CBUAE) (CBUAE) £42,000,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Entain Group Pty Ltd (AUSTRAC) £94,350,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Bank of America, N.A. (OFAC) £9,097,085.40: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Bank of America, National Association (OCC) £585,000,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - TERA PORTFÖY YÖNETİMİ ANONİM ŞİRKETİ (SPK) £560,504,566.42: single amount >= GBP 5,000,000 that is not attested against the official notice
  - LAEP INVESTMENTS LTD (CVM) £5,712,079.62: single amount >= GBP 5,000,000 that is not attested against the official notice
  - 농협은행주식회사 (FSS) £23,139,150.00: FSS disclosure has several monetary components; stored amount is not one fine
  - 무궁화캐피탈㈜ (FSS) £1,938,000.00: FSS disclosure has several monetary components; stored amount is not one fine
  - 지에이코리아주식회사 (FSS) £2,080,557.00: FSS disclosure has several monetary components; stored amount is not one fine
  - 신한은행 (FSS) £22,084,650.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Firmenich International Sàrl (CMA) £20,640,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Givaudan SA (CMA) £39,960,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - International Flavors & Fragrances Inc. (CMA) £24,570,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Deloitte (FRC) £6,050,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - The Star Pty Limited and The Star Entertainment QLD Limited (AUSTRAC) £132,600,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - American Express National Bank (OCC) £273,000,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Banque Postale (ACPR) £5,525,000.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - 삼성생명보험주식회사 (FSS) £1,473,564.00: FSS disclosure has several monetary components; stored amount is not one fine
  - 국민은행 (FSS) £98,971,380.00: FSS disclosure has several monetary components; stored amount is not one fine
  - 한국스탠다드차타드은행 (FSS) £10,212,120.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - Mr Andries Benjamin (Ben) la Grange Steinhoff International Holdings N.V. (Steinhoff International) (FSCA) £12,496,875.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - 인카금융서비스㈜ (FSS) £3,027,327.00: FSS disclosure has several monetary components; stored amount is not one fine
  - TERA PORTFÖY YÖNETİMİ ANONİM ŞİRKETİ (SPK) £82,780,445.34: single amount >= GBP 5,000,000 that is not attested against the official notice
  - 주식회사 하나은행 (FSS) £52,710,750.00: single amount >= GBP 5,000,000 that is not attested against the official notice
  - 한국투자증권 (FSS) £5,276,490.00: FSS disclosure has several monetary components; stored amount is not one fine
- Also check the same for the year-ago and previous-quarter windows (see exclusions in the JSON).
- Write the prose yourself, then run: npx tsx scripts/check-quarterly-article.ts --slug=<slug> --year=<y> --quarter=<q>
