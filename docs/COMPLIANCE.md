# Compliance

What Indian law and the usual web standards ask of this site, how it answers, and what only the practice can do. This is a working checklist, not legal advice.

**How each rule was checked.** *Read* means the text itself was read for this project. *Reported* means a secondary source was read. *Unchecked* means the row rests on general knowledge, so a lawyer should confirm it before anyone relies on it. Checked in December 2026.

## Profession

| Rule | How the site meets it | What the practice must do | Checked |
| --- | --- | --- | --- |
| Architects (Professional Conduct) Regulations, 1989, reg. 2(1)(xxv): an architect shall not advertise professional services. Exceptions include descriptions of work in public media for no payment (d), and a name in directory or website classified columns (h). A breach is professional misconduct. | The copy states facts. It has no superlatives, rankings, testimonials, fees or offers, and a professional notice is on every page. | Approve every page. Do not buy ads or paid placement for the site. The regulation does not clearly cover an architect's own website, so ask the Council of Architecture if in doubt. | Read |
| Architects Act, 1972, s. 37: only a registered architect or a firm of architects may use the title. | The registration number prints in the footer and on the legal page once supplied. Release is blocked without it. | Supply the number and keep the registration renewed. | Reported |
| Truthful claims (Consumer Protection Act, 2019; guidelines on misleading advertisements, 2022). | Every project figure is traced to a register entry. | Confirm the practice's role in each project. For Royal Enclave the register gives the firm as "Nakhuda Associates" and names no person. | Unchecked |
| Real Estate (Regulation and Development) Act, 2016, s. 11(2): a promoter's advertisement must show the registration number and the authority's website. | The practice is not a promoter, but both are shown. The legal page says nothing here is an offer to sell. | Check the figures against MahaRERA itself. They were read on third-party copies. | Unchecked |

## Personal data

| Rule | How the site meets it | What the practice must do | Checked |
| --- | --- | --- | --- |
| Digital Personal Data Protection Act, 2023 and Rules, 2025. Most duties are reported to start on 13 May 2027. In January 2026 the ministry consulted on bringing that forward, and the outcome was not found. | The site collects no personal data: no cookies, analytics, accounts or form receipt. The privacy page explains what happens when a visitor writes in, and lists their rights. | Name a person for privacy questions. Answer requests. Decide how long enquiries are kept, and delete them then: the privacy page says they go once they are no longer needed. Recheck the start date in early 2027. | Reported |
| Information Technology Act, 2000, s. 43A and the 2011 rules on sensitive personal data, until the newer law replaces them. | A privacy policy is published, and no sensitive data is asked for. | Protect the mailbox and WhatsApp account that receive enquiries: long password, two-step sign-in. | Unchecked |
| CERT-In directions, 28 April 2022: report certain cyber incidents within six hours. | Static files leave little to attack. `security.txt` tells researchers where to write. | Keep the host's support contact at hand, and report a break-in. | Unchecked |

## Access

| Rule | How the site meets it | What the practice must do | Checked |
| --- | --- | --- | --- |
| Rights of Persons with Disabilities Act, 2016, s. 46, and rule 15, which refers to IS 17802. | Built to WCAG 2.2 AA: keyboard use, visible focus, contrast, a motion switch, full text without scripts. Automated checks run in the browser tests. | Offer information in another form when asked. Arrange a test with people who use assistive technology. | Unchecked |

## Licences

| Material | Licence | How the site meets it | Checked |
| --- | --- | --- | --- |
| Streets and water from OpenStreetMap | ODbL | Credit linked to openstreetmap.org/copyright beside the map on the first screen, small and faint, and on the legal page, which every footer links to. It fades with the name on scroll. Do not remove it | Read |
| Road filter from city-roads | MIT | Author and licence credited on the legal page, licence text in `THIRD-PARTY.md` | Read |
| Commissioner and Gulzar | SIL OFL 1.1 | Authors credited on the legal page. Commissioner's licence is published beside its files, in `public/fonts/OFL.txt`. Gulzar's font file is not part of the site: one word was drawn from its outlines. Both licences also lie in `data/fonts/` | Read |
| Besley, in the classic design | SIL OFL 1.1 | Authors credited on the legal page of that design. The licence is published beside the files, in `classic/public/fonts/OFL.txt`, and lies in `data/fonts/` | Read |

The classic design in `classic/` uses no map data and no code from city-roads, so it carries neither credit.

The map shows one town, with no national boundary and no labelled sensitive site.

## Security

| Standard | How the site meets it | What the practice must do |
| --- | --- | --- |
| Content Security Policy, OWASP secure headers | One source, `build/security.ts`. Nothing loads from another origin, inline code is refused, and Trusted Types allow one named policy, for the map worker. | Check the live site at securityheaders.com after each change of host. |
| HTTPS | HSTS for one year. The Apache file redirects http to https. | Turn on the host's certificate and its automatic renewal: with HSTS, a lapsed certificate locks returning visitors out. Add `includeSubDomains` once every subdomain has https. |
| Supply chain | No runtime dependencies. Build tools are locked in `package-lock.json`. | Run `npm audit` before each release. |
| RFC 9116 `security.txt` | Written by the build once email and web address are set. It expires after 300 days. | Rebuild and upload at least every nine months. |
| Domain and email | Outside this project. | Two-step sign-in at the registrar and host. Set SPF, DKIM and DMARC so nobody can send mail in the practice's name. |

## Before launch

`npm run preflight` lists what is still open. `npm run release` refuses to build until the list is empty. Until then, a host that builds the site makes a preview: every page names the details that are samples, and search engines are asked not to list it. The pages do not say that the practice has yet to approve them, and they name a real architect at a public address, so show it to the practice early and take it down if the practice objects.
