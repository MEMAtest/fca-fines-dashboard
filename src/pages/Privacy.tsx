import { Link } from "react-router-dom";
import { useSEO } from "../hooks/useSEO.js";
import "../styles/about.css";
import { ExportAccountLine } from "../account/ExportAccountLine.js";

export function Privacy() {
  useSEO({
    title: "Privacy Notice | RegActions",
    description: "How RegActions and MEMA Consultants use personal information, including export sign-ups, API registrations and Board Pack requests.",
  });
  return (
    <div className="about-page">
      <section className="about-hero">
        <div className="about-hero__grid"><div className="about-hero__content">
          <p className="about-eyebrow">Privacy</p>
          <h1>Privacy notice</h1>
          <p>Last updated 1 January 2027</p>
        </div></div>
      </section>
      <section className="about-section">
        <h2>Who we are</h2>
        <p>RegActions is a public regulatory enforcement intelligence platform built and operated by MEMA Consultants. Questions or rights requests can be sent to <a href="mailto:contact@memaconsultants.com">contact@memaconsultants.com</a>.</p>
        <h2>Signing up to export data</h2>
        <p>Reading the site needs no account. To download data (spreadsheets, PDFs and other files) you sign up free with your email address, and the first time your name and organisation. We email a 6-digit code to check the address is yours.</p>
        <p>We keep your name, organisation, email address, whether you asked for the weekly digest, when you signed up, and a record of each export: what it was, the file format, the number of rows, the page and the time. We use this to know who uses the data and what is useful, and to protect the service from abuse, on the basis of our legitimate interests in running it. Signing up is not marketing consent. The weekly digest is a separate choice that starts unticked, and every digest has an unsubscribe link.</p>
        <p>While a code is waiting we store only a scrambled (keyed hash) form of it, and of your email and network address to limit how many codes can be sent and how many wrong tries can be made. These are cleared after a day. When you sign in we set one cookie so you stay signed in for up to 180 days. You can sign out from any export, or at the bottom of the page.</p>
        <p>If you save a country checklist it is kept in your browser. If you are signed in we also keep it with your account, so it opens on your other devices: your answers, ticks and notes, and when you saved it. Please leave customer names out of your notes. To remove one, clear the checklist and save it again.</p>
        <p>If you set your own rating for a country we keep it with your account: the rating, your reason, any review date, when you set it and what our rating was that day. Earlier ratings stay on the record so you can show why you decided. Please leave customer names out of your reasons.</p>
        <p>We delete your sign-up, export record, saved checklists and own ratings after 24 months without an export, a saved checklist or a new rating. To have them deleted sooner, email <a href="mailto:contact@memaconsultants.com">contact@memaconsultants.com</a>.</p>
        <ExportAccountLine check />
        <h2>Questions you ask</h2>
        <p>When Ask can’t answer a question, or can only answer part of it, we keep the wording, the date and what Ask replied, so we can improve it. With it we don’t save your name, account, network address, browser or the time you asked. We remove email addresses, links, and phone and other long numbers before saving, and delete each question within 90 days. For questions Ask does answer, we save no wording and only add one to a daily count.</p>
        <p>Your question is also part of the page address, like any web search. Our hosting provider’s short-term request logs hold the addresses that were opened, with the network address and time, to run and protect the site. We leave questions out of our visitor statistics. Routine backups may hold a deleted question until the backup itself expires.</p>
        <p>A question can itself name a person, so please use public names only. We rely on our legitimate interest in improving the service. You can object, or ask us to delete a question sooner, by emailing <a href="mailto:contact@memaconsultants.com">contact@memaconsultants.com</a>. It helps to give us the wording, because we can’t tell who asked.</p>
        <p>The site’s search boxes keep the words searched for, the filters used, the time and how many results there were, so we can improve search. We don’t keep who searched.</p>
        <h2>Board Pack downloads</h2>
        <p>When you request a Board Pack, we collect your name, work email address, organisation, selected firm profile, consent choices, request time, IP address and browser information. We use these details to provide the requested PDF, record the request, protect the service from abuse, maintain an audit trail and notify the MEMA board advisory team.</p>
        <p>We only use your email for marketing follow-up when you select the separate optional marketing consent box. You can withdraw that consent at any time by emailing us.</p>
        <h2>Developer API registration and use</h2>
        <p>When you apply for API access, we collect the organisation name, responsible contact, work email, intended use, requested term, expected request volume, submission time and a pseudonymised network fingerprint. We use this information to review the application, contact you, set appropriate access limits, issue and administer keys, prevent abuse and keep a commercial and security record.</p>
        <p>When a registered key is used, we record the organisation and key identifier, endpoint, request time, access outcome, technical client information and a pseudonymised network fingerprint. We do not place API response contents in the usage log. API keys are stored as one-way hashes rather than in readable form.</p>
        <h2>Lawful bases and retention</h2>
        <p>We use the information needed to review, provide, measure and secure the requested service on the basis of legitimate interests, contract administration and steps taken at your request. We use consent for optional marketing follow-up. We retain service, registration and usage records only for as long as needed for delivery, licensing, security, dispute handling and proportionate business follow-up, then delete or anonymise them.</p>
        <h2>Who receives the information</h2>
        <p>Authorised RegActions and MEMA Consultants personnel can access the request. Our infrastructure, database and email delivery providers process information on our behalf. We do not place your name or email address in the generated PDF or in shareable dashboard URLs.</p>
        <h2>Your rights</h2>
        <p>You may ask for access, correction, deletion, restriction or portability of your personal information, and may object to certain uses. You can also complain to the UK Information Commissioner's Office. We may need to verify your identity before acting on a request.</p>
        <h2>Other product use</h2>
        <p>Saved workspace views are kept in your browser on the device you use. Public workspace share URLs contain selected filters only and should not contain personal information. </p>
        <p>We and our hosting provider count page views, and we count downloads, prints, and the buttons and links people press, so we can see what is useful and who the site is reaching.</p>
        <p>With each of these we record the page, the time, the country, and a code that lets us count a visitor once a day and see which pages were opened, and what was pressed or downloaded, in the same visit. The code changes every day and is made on our servers from the network address and browser type. With a page view we also record the nearest town, whether it was a computer, phone or tablet, and a scrambled form of the browser type. If the connection is registered to a company or public body with a network of its own, we record the name of that organisation, which we find by comparing the network address with a public list. We do not do this for home or mobile connections. With the first page of a visit we record the name of the site that linked to us, but not which of its pages, and any short label the link carried, such as “email”.</p>
        <p>We do not store the address with these records, we do not record what you type in these counts, and we do not put anything on your device to do this. We clear the code, the town and the organisation’s name after 13 months. We rely on our legitimate interest in running and improving the site.</p>
        <p>To opt out, turn on “Do Not Track” or “Global Privacy Control” in your browser. We still count the page view, download or press, with its time and page, and the scrambled browser type of a page view. We record no country, town, organisation, code, device, linking site or label, and our hosting provider’s own visit counter is turned off. You can also object by emailing us.</p>
        <p><Link to="/board-pack">Return to the Board Pack</Link></p>
      </section>
    </div>
  );
}
