Amitek Quotation Pad (digital)
The digital version of the three printed Amitek quotation pads:
Designer Floors and Walls
Industrial Flooring
Waterproofing
The salesperson fills the form on a phone or computer. The tool shows the quotation on the same A4 design as the printed pad, and works out the totals.
What it does
Fill the details: client details, site status and site type, products and rates, other expenses, delivery schedule, remarks and terms.
Rates are typed by hand. The tool fills these by itself, and a number you type always wins:
Material cost per sq ft = per kg cost ÷ coverage
Apply and supply cost = material + labour
Amount = quantity × rate (per kg cost when the unit is kg, apply and supply cost when the unit is sq ft)
Total without tax, GST (18% by default) and total with tax, with the amount in words
Discount in % or ₹, taken off before GST.
Edit table columns: rename any heading, or hide the coverage and cost columns from the client’s copy.
Certificate watermark (Amitek quotations only) can be turned off above the preview.
Only filled products go on the quotation. Tick "Show all pad products" to print every product of the pad.
Back page (company facts, product range and the site sketch box) can be added with one tick. Site notes typed in the form print inside the sketch box.
Save keeps quotations in this browser. Saved opens, copies or deletes them, and makes a backup file.
PDF makes an A4 PDF. On a phone it opens the share menu, so the PDF can go straight to WhatsApp.
WhatsApp opens a chat with the client's number and a short summary of the quotation.
Print prints the A4 pages (or "Save as PDF" from the print window).
Quotation numbers are made automatically, like `AMK/QP/WP/2612/001`. The start and the next serial number can be changed in Settings, where each salesperson also saves their name and number once.
Quotation for an applicator
Choose An applicator under "Who gives this quotation?". Add the applicator's firm name, contact person, phone, GSTIN, address, logo and bank or UPI details once; after that they can be chosen from a list. The quotation then shows:
the applicator's name and logo at the top, with a line such as "Amitek Trained Applicator" (four wordings to choose from)
the applicator's billing and payment details instead of Amitek's
"Prepared by" with the applicator's name, and the applicator's signature line
the footer "This quotation is proudly made with Amitek" and the Amitek product helpline
a small line: "This quotation, the work and the bill are from (firm). Amitek makes the products named in it."
The applicator gets a "Ask Amitek on WhatsApp" button for help. A link ending in `?mode=applicator` opens the tool straight in applicator mode, so it can be shared with applicators.
Company record in Google Sheet
When `js/config.js` has the Web app URL, every save, PDF, WhatsApp and print also sends a copy of the quotation to the company Google Sheet, quietly in the background. Nothing about it is shown in the tool. If the phone has no internet, the copy waits and is sent later.
The sheet has three tabs:
Quotations – one row per quotation with its latest numbers, coordinator, client and total
Items – one row per product of each quotation
Activity – one row for every save, PDF, WhatsApp and print, with time and coordinator
Setup steps are in `apps-script/SETUP.md`.
Important
Quotations are saved only in the browser on that device. If the browser data is cleared, they are lost. Use Saved → Backup now and then, and keep the file safe. Restore from backup brings them back on any device.
Hosting
This is a plain static site (HTML, CSS and JavaScript, no build step). It runs on GitHub Pages:
Settings → Pages → Source: Deploy from a branch → Branch: `main`, folder `/ (root)`.
After the first visit it also works without internet (except making a PDF the first time, which loads the PDF maker from the internet).
Files
`index.html` – the page
`css/pad.css` – the A4 quotation design
`css/app.css` – the form and screen layout
`js/data.js` – pads, products, company details, bank details and standard terms. Change products or terms here.
`js/app.js` – the tool
`assets/` – pad textures, logo and app icons
`sw.js` – offline support. Change `VERSION` in it when you change any file, so phones get the new version.
