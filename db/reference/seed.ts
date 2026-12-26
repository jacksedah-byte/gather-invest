/** Identity and reference data only. No prices, ratios or dividends are seeded: those come from providers or verified imports. */
export const EXCHANGES = [["NSE", "Nairobi Securities Exchange", "Kenya", "KES", "Africa/Nairobi"], ["NYSE", "New York Stock Exchange", "United States", "USD", "America/New_York"], ["NASDAQ", "Nasdaq", "United States", "USD", "America/New_York"], ["ARCA", "NYSE Arca", "United States", "USD", "America/New_York"], ["BATS", "Cboe BZX", "United States", "USD", "America/New_York"], ["LSE", "London Stock Exchange", "United Kingdom", "GBP", "Europe/London"], ["XETRA", "Xetra (Frankfurt)", "Germany", "EUR", "Europe/Berlin"], ["TSE", "Tokyo Stock Exchange", "Japan", "JPY", "Asia/Tokyo"], ["HKEX", "Hong Kong Exchanges", "Hong Kong", "HKD", "Asia/Hong_Kong"]];

const NSE_NOTE = "Identity compiled from public listings in December 2026. Confirm symbol and status on nse.co.ke.";
/** sector | TICKER=Name;... — a leading ! marks a security whose trading or listing status is doubtful. */
export const NSE_EQUITIES: Record<string, string> = {
  Agriculture: "EGAD=Eaagads Ltd;KUKZ=Kakuzi Plc;KAPC=Kapchorua Tea Kenya Plc;LIMT=Limuru Tea Plc;SASN=Sasini Plc;WTK=Williamson Tea Kenya Plc",
  "Automobiles & Accessories": "CGEN=Car & General (Kenya) Plc",
  Banking: "ABSA=Absa Bank Kenya Plc;BKG=BK Group Plc;DTK=Diamond Trust Bank Kenya Ltd;EQTY=Equity Group Holdings Plc;FMLY=Family Bank Ltd;HFCK=HF Group Plc;IMH=I&M Group Plc;KCB=KCB Group Plc;NCBA=NCBA Group Plc;SBIC=Stanbic Holdings Plc;SCBK=Standard Chartered Bank Kenya Ltd;COOP=Co-operative Bank of Kenya Ltd",
  "Commercial & Services": "!DCON=Deacons (East Africa) Plc;EVRD=Eveready East Africa Plc;XPRS=Express Kenya Plc;HBE=Homeboyz Entertainment Plc;KQ=Kenya Airways Plc;LKL=Longhorn Publishers Plc;NBV=Nairobi Business Ventures Plc;NMG=Nation Media Group Plc;SMER=Sameer Africa Plc;SGL=Standard Group Plc;TPSE=TPS Eastern Africa Plc (Serena);!UCHM=Uchumi Supermarket Plc;SCAN=WPP Scangroup Plc",
  "Construction & Materials": "!ARM=ARM Cement Plc;!BAMB=Bamburi Cement Plc;CRWN=Crown Paints Kenya Plc;CABL=East African Cables Plc;PORT=East African Portland Cement Plc",
  "Energy & Petroleum": "KEGN=KenGen Plc;KPC=Kenya Pipeline Company Plc;KPLC=Kenya Power & Lighting Plc;TOTL=TotalEnergies Marketing Kenya Plc;!UMME=Umeme Ltd",
  Insurance: "BRIT=Britam Holdings Plc;CIC=CIC Insurance Group Plc;JUB=Jubilee Holdings Ltd;KNRE=Kenya Reinsurance Corporation Ltd;LBTY=Liberty Kenya Holdings Ltd;SLAM=Sanlam Allianz Holdings (Kenya) Plc",
  Investment: "CTUM=Centum Investment Company Plc;HAFR=Home Afrika Ltd;!KURV=Kurwitu Ventures Ltd;OCH=Olympia Capital Holdings Ltd;!TCL=TransCentury Plc",
  "Investment Services": "NSE=Nairobi Securities Exchange Plc",
  "Manufacturing & Allied": "!AMAC=Africa Mega Agricorp Plc;BOC=BOC Kenya Plc;BAT=British American Tobacco Kenya Plc;CARB=Carbacid Investments Plc;EABL=East African Breweries Plc;FTGH=Flame Tree Group Holdings Ltd;!MSC=Mumias Sugar Company Ltd;SKL=Shri Krishana Overseas Plc;UNGA=Unga Group Ltd",
  Telecommunications: "SCOM=Safaricom Plc",
};
export const NSE_OTHER = [["LAPR", "LAPTrust Imara I-REIT", "REIT", "Real Estate"], ["ALP", "ALP Industrial I-REIT", "REIT", "Real Estate"], ["GLD", "NewGold ETF (Nairobi listing)", "ETF", "Commodities"], ["SMWF", "Satrix MSCI World Feeder ETF (Nairobi listing)", "ETF", "Global equity"]];
export { NSE_NOTE };
export const NSE_MISSING_NOTE = "Quickmart and the TRIFIC Green USD I-REIT were reported as 2026 listings, but their trading symbols could not be confirmed, so they are not seeded. Add them from Administration once verified.";

export const INDICES: [string, string, string, string, Record<string, string>][] = [
  ["NASI", "NSE All Share Index", "NSE", "KES", {}], ["NSE20", "NSE 20 Share Index", "NSE", "KES", {}], ["NSE25", "NSE 25 Share Index", "NSE", "KES", {}], ["NSE10", "NSE 10 Share Index", "NSE", "KES", {}],
  ["SPX", "S&P 500", "NYSE", "USD", { fred: "SP500", fmp: "^GSPC", eodhd: "GSPC.INDX" }], ["IXIC", "NASDAQ Composite", "NASDAQ", "USD", { fred: "NASDAQCOM", fmp: "^IXIC", eodhd: "IXIC.INDX" }],
  ["DJI", "Dow Jones Industrial Average", "NYSE", "USD", { fred: "DJIA", fmp: "^DJI", eodhd: "DJI.INDX" }], ["RUT", "Russell 2000", "NYSE", "USD", { fmp: "^RUT", eodhd: "RUT.INDX" }],
  ["FTSE", "FTSE 100", "LSE", "GBP", { fmp: "^FTSE", eodhd: "FTSE.INDX" }], ["DAX", "DAX", "XETRA", "EUR", { fmp: "^GDAXI", eodhd: "GDAXI.INDX" }], ["N225", "Nikkei 225", "TSE", "JPY", { fmp: "^N225", eodhd: "N225.INDX" }], ["HSI", "Hang Seng Index", "HKEX", "HKD", { fmp: "^HSI", eodhd: "HSI.INDX" }],
];
/** ticker, exchange, name, sector, CIK where known (filled by the US directory import otherwise) */
export const US_EQUITIES = `AAPL|NASDAQ|Apple Inc.|Technology|320193
MSFT|NASDAQ|Microsoft Corporation|Technology|789019
GOOGL|NASDAQ|Alphabet Inc. Class A|Communication Services|1652044
AMZN|NASDAQ|Amazon.com, Inc.|Consumer Discretionary|1018724
NVDA|NASDAQ|NVIDIA Corporation|Technology|1045810
META|NASDAQ|Meta Platforms, Inc.|Communication Services|1326801
JNJ|NYSE|Johnson & Johnson|Healthcare|200406
PG|NYSE|Procter & Gamble Company|Consumer Staples|80424
KO|NYSE|Coca-Cola Company|Consumer Staples|21344
PEP|NASDAQ|PepsiCo, Inc.|Consumer Staples|77476
JPM|NYSE|JPMorgan Chase & Co.|Banking|19617
BAC|NYSE|Bank of America Corporation|Banking|70858
XOM|NYSE|Exxon Mobil Corporation|Energy|34088
VZ|NYSE|Verizon Communications Inc.|Communication Services|732712
T|NYSE|AT&T Inc.|Communication Services|732717
PFE|NYSE|Pfizer Inc.|Healthcare|78003
F|NYSE|Ford Motor Company|Consumer Discretionary|37996
INTC|NASDAQ|Intel Corporation|Technology|50863
O|NYSE|Realty Income Corporation|Real Estate|726728
WMT|NASDAQ|Walmart Inc.|Consumer Staples|104169`.split("\n").map((l) => l.split("|"));
/** ticker, exchange, name, category, domicile, distribution policy, currency */
export const ETFS = `VOO|ARCA|Vanguard S&P 500 ETF|S&P 500|United States|distributing|USD
SPY|ARCA|SPDR S&P 500 ETF Trust|S&P 500|United States|distributing|USD
IVV|ARCA|iShares Core S&P 500 ETF|S&P 500|United States|distributing|USD
VTI|ARCA|Vanguard Total Stock Market ETF|Broad market|United States|distributing|USD
QQQ|NASDAQ|Invesco QQQ|NASDAQ-focused|United States|distributing|USD
QQQM|NASDAQ|Invesco NASDAQ 100 ETF|NASDAQ-focused|United States|distributing|USD
SCHD|ARCA|Schwab U.S. Dividend Equity ETF|Dividend|United States|distributing|USD
VYM|ARCA|Vanguard High Dividend Yield ETF|Dividend|United States|distributing|USD
VIG|ARCA|Vanguard Dividend Appreciation ETF|Dividend|United States|distributing|USD
VXUS|NASDAQ|Vanguard Total International Stock ETF|International|United States|distributing|USD
VWO|ARCA|Vanguard FTSE Emerging Markets ETF|Emerging markets|United States|distributing|USD
IEMG|ARCA|iShares Core MSCI Emerging Markets ETF|Emerging markets|United States|distributing|USD
BND|NASDAQ|Vanguard Total Bond Market ETF|Bond|United States|distributing|USD
AGG|ARCA|iShares Core U.S. Aggregate Bond ETF|Bond|United States|distributing|USD
SGOV|ARCA|iShares 0-3 Month Treasury Bond ETF|Treasury|United States|distributing|USD
TLT|NASDAQ|iShares 20+ Year Treasury Bond ETF|Treasury|United States|distributing|USD
XLF|ARCA|Financial Select Sector SPDR Fund|Sector|United States|distributing|USD
XLK|ARCA|Technology Select Sector SPDR Fund|Technology|United States|distributing|USD
VGT|ARCA|Vanguard Information Technology ETF|Technology|United States|distributing|USD
XLV|ARCA|Health Care Select Sector SPDR Fund|Healthcare|United States|distributing|USD
XLP|ARCA|Consumer Staples Select Sector SPDR Fund|Consumer staples|United States|distributing|USD
VNQ|ARCA|Vanguard Real Estate ETF|REIT|United States|distributing|USD
VT|ARCA|Vanguard Total World Stock ETF|Global equity|United States|distributing|USD
CSPX|LSE|iShares Core S&P 500 UCITS ETF USD (Acc)|S&P 500|Ireland|accumulating|USD
VUSA|LSE|Vanguard S&P 500 UCITS ETF (Dist)|S&P 500|Ireland|distributing|GBP
VWRA|LSE|Vanguard FTSE All-World UCITS ETF (USD) Acc|Global equity|Ireland|accumulating|USD
VWRL|LSE|Vanguard FTSE All-World UCITS ETF (USD) Dist|Global equity|Ireland|distributing|GBP`.split("\n").map((l) => l.split("|"));

export const PROVIDER_ROWS = [["fred", "FRED (St. Louis Fed)", 5], ["finnhub", "Finnhub", 10], ["mansa", "Mansa Markets", 15], ["twelvedata", "Twelve Data", 20], ["fmp", "Financial Modeling Prep", 30], ["eodhd", "EODHD", 40], ["alphavantage", "Alpha Vantage", 90], ["edgar", "SEC EDGAR", 10], ["fx", "ExchangeRate-API (open access)", 10], ["rss", "News feeds", 10], ["worldbank", "World Bank", 10]] as const;
export const NEWS_SOURCES = [["fed", "Federal Reserve", "https://www.federalreserve.gov/feeds/press_all.xml", "United States", "Central bank"], ["sec", "US SEC", "https://www.sec.gov/news/pressreleases.rss", "United States", "Regulatory"], ["ecb", "European Central Bank", "https://www.ecb.europa.eu/rss/press.html", "Euro area", "Central bank"]];

/** Rates reported by Kenyan press, December 2026; not yet checked against the CMA/CDSC schedules, so verified_at stays empty. */
const FEE_SRC = "https://businessradar.co.ke/cdsc-levy-nse-share-trades-2027/";
export const FEES = [
  ["Brokerage commission", 1.76, "Trades below KSh 100,000", null, null, "https://businessradar.co.ke/how-to-buy-shares-nse-kenya/", "Reported schedule. Brokers may charge less or set a minimum fee; use your broker's tariff."],
  ["Brokerage commission", 1.5, "Trades of KSh 100,000 and above", null, null, "https://businessradar.co.ke/how-to-buy-shares-nse-kenya/", "Reported schedule. Confirm with your broker."],
  ["NSE transaction levy", 0.12, "All equity trades", null, null, FEE_SRC, null], ["CMA transaction levy", 0.12, "All equity trades", null, null, FEE_SRC, null],
  ["CDSC transaction levy", 0.08, "All equity trades", null, "2026-12-31", FEE_SRC, null], ["CDSC transaction levy", 0.12, "All equity trades", "2027-01-01", null, FEE_SRC, "Increase effective 1 January 2027."],
  ["Guarantee and investor compensation funds", 0.02, "All equity trades", null, null, FEE_SRC, "Sources differ on the split between the two funds."],
];
export const BROKERS = [
  ["Interactive Brokers", "https://www.interactivebrokers.com", "SEC/FINRA (US), FCA (UK) and others. Not a CMA Kenya licensee.", "US, UK, Europe, Asia", "unverified", "https://www.interactivebrokers.com/support/faq/content/accept-applicants-country-28216848", "Its FAQ says it accepts residents of most countries. Kenya is not named in the text reviewed, so confirm during application."],
  ["CMA-licensed stockbrokers and investment banks", "https://licensees.cma.or.ke", "Capital Markets Authority, Kenya", "NSE; some offer foreign securities", "unverified", "https://licensees.cma.or.ke", "Use the official register to confirm a licence before sending money. They serve the local market, but confirm acceptance, international access and fees with the firm."],
];
