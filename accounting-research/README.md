# Footnote: accounting research with references

Ask an accounting question and get an answer built from the sources you have loaded. Every reference
shows the passage it rests on, with the ASC paragraph, rule, statute section or handbook page.

It runs on your own computer, because the library holds copyrighted guides that must not go on a public site.

## Set up

You need Python 3.10 or newer and an Anthropic account, which bills you for each question.

```bash
cd accounting-research
python3 -m venv .venv && source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

The SEC refuses programs that do not say who runs them. Create `settings.json` in this folder. The name and
email go only to the SEC, and git ignores the file:

```json
{"sec_contact": "Your Name you@example.com"}
```

Then start it and open <http://localhost:8765>:

```bash
python3 -m footnote
```

Under **Sources**, choose **Load everything**, then add your handbooks.

## Where each source comes from

| Source | How it gets in |
|---|---|
| SEC Regulations S-X, S-K and G | Automatic, from the eCFR API |
| Staff Accounting Bulletins, Financial Reporting Manual, C&DIs | Automatic, from sec.gov |
| SEC comment letters and replies | Searched live on EDGAR for each question (last six years), then kept |
| State statutes | Automatic for 27 states and DC; by hand for the other 23 |
| FASB ASC and ASUs | You save pages or PDFs. The ASC site blocks programs |
| PCAOB standards, guidance, discussions | You save the files. PCAOB's terms bar automated downloading |
| KPMG, EY, PwC, Deloitte guides | You save the PDFs. Links are on the Sources page |

State loading covers the corporation act and, for some states, the LLC act. To widen it, edit `start`,
`follow` (a pattern links must match) and `limit` in `sources.json`. The crawler obeys robots.txt and
waits a second between requests. It does not read each site's terms of use, so check those first.

You can also put files straight into `library/` (or `library/CA/` for a state's law) and run an update.

## Commands

```bash
python3 -m footnote update                 # refresh everything
python3 -m footnote update ecfr state:DE   # refresh some
python3 -m footnote letters '"principal versus agent"' --count 40
python3 -m footnote find '606-10-55-36'    # search without Claude
python3 -m footnote ask 'Gross or net revenue for a reseller?'
```

## How an answer is made

1. Claude writes searches in the literature's own vocabulary and picks the states that matter.
2. The searches run in a local SQLite index. Each kind of source is searched separately, so long
   handbooks cannot crowd out the rules.
3. Claude answers from those passages with the API's citations feature, which copies each quote from the
   stored text. Anything Claude adds from general knowledge should be labelled "Not in your sources".

A quote being real does not mean the conclusion is right. Read the passage, check the edition is current,
and use professional judgment. Your question and the matching passages are sent to Anthropic.

Tests: `python3 -m pytest`
