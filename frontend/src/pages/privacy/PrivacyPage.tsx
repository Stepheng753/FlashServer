import { usePageStyles } from '../../lib/usePageStyles';
import pageCss from './privacy.css?inline';
import { usePageTitle } from '../../lib/usePageTitle';

/** Public: linked from the Google OAuth consent screen. */
export default function PrivacyPage() {
  usePageStyles(pageCss);
  usePageTitle('Flash Server - Privacy Policy');
  return (
    <div className="page-wrapper">
      <div className="container">
        <div className="policy-card">
          <div className="header-badge">
            <span className="badge-dot"></span>
            Privacy Policy
          </div>

          <h1>Privacy Policy</h1>
          <div className="subtitle">Crossroads Tutoring & Developer Services</div>

          <div className="meta-bar">
            <div className="meta-item"><strong>Application:</strong> Crossroads Tutoring Billing & Operations</div>
            <div className="meta-item"><strong>Developer:</strong> Stephen Giang</div>
            <div className="meta-item"><strong>Effective Date:</strong> September 21, 2026</div>
          </div>

          <p>
            This Privacy Policy explains how Crossroads Tutoring and developer tools hosted at <code>dev.stepheng753.com</code> ("we", "us", or "our") handle user data when you authenticate and use our Google Cloud API integration. We are committed to safeguarding your privacy and ensuring transparency regarding any data accessed through Google APIs.
          </p>

          <h2>1. Scope of This Policy</h2>
          <p>
            This policy applies strictly to the Crossroads Tutoring administrative, billing, and scheduling software operated by Stephen Giang. The application is an internal productivity tool designed to streamline weekly lesson tracking, invoice preparation, and administrative notifications.
          </p>

          <h2>2. Google User Data Accessed & Permissions</h2>
          <p>
            Our application requests access to specific Google user data strictly necessary to execute its primary billing and calendar calculation functions. We request the following Google OAuth 2.0 scopes:
          </p>

          <div className="scope-box">
            <div className="scope-title">
              <span>📅 Google Calendar (Read-Only)</span>
            </div>
            <p><span className="scope-code">https://www.googleapis.com/auth/calendar.readonly</span></p>
            <p className="scope-desc">
              <strong>Purpose:</strong> To query calendar events on the designated tutoring calendar, calculate student lesson hours during the billing week, and filter events that start within the target billing window. We do not edit, delete, or create calendar events.
            </p>
          </div>

          <div className="scope-box">
            <div className="scope-title">
              <span>📁 Google Drive</span>
            </div>
            <p><span className="scope-code">https://www.googleapis.com/auth/drive</span></p>
            <p className="scope-desc">
              <strong>Purpose:</strong> To copy the weekly billing spreadsheet template into the designated yearly archive folder in Google Drive and manage spreadsheet file naming for administrative review.
            </p>
          </div>

          <div className="scope-box">
            <div className="scope-title">
              <span>📊 Google Sheets</span>
            </div>
            <p><span className="scope-code">https://www.googleapis.com/auth/spreadsheets</span></p>
            <p className="scope-desc">
              <strong>Purpose:</strong> To read student roster names and previous unpaid balances, write calculated tutoring hours into student rows, and update payment status records.
            </p>
          </div>

          <div className="scope-box">
            <div className="scope-title">
              <span>✉️ Gmail (Send)</span>
            </div>
            <p><span className="scope-code">https://www.googleapis.com/auth/gmail.send</span></p>
            <p className="scope-desc">
              <strong>Purpose:</strong> To automatically send a weekly summary notification email containing billing metrics and spreadsheet links directly to the administrator (<a href="mailto:stepheng753@gmail.com">stepheng753@gmail.com</a>). We do not read, access, or delete your emails.
            </p>
          </div>

          <h2>3. How We Use Google User Data</h2>
          <p>The data retrieved via Google APIs is used exclusively for:</p>
          <ul>
            <li>Calculating tutoring session durations for each enrolled student during the active billing cycle.</li>
            <li>Populating weekly invoice spreadsheets with lesson hours, rates, and rollover balances.</li>
            <li>Sending automated administrative calculation summary alerts to the developer/operator.</li>
          </ul>

          <div className="callout-box">
            <div className="callout-title">
              <span>🔒 Google API Services User Data Policy Compliance</span>
            </div>
            <p className="callout-content">
              The Crossroads Tutoring application's use and transfer of information received from Google APIs to any other app will adhere to the{' '}
              <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">Google API Services User Data Policy</a>,
              including the <strong>Limited Use</strong> requirements.
            </p>
          </div>

          <h2>4. Data Sharing, Selling, and Disclosure</h2>
          <p>We hold a strict policy regarding the privacy of your data:</p>
          <ul>
            <li><strong>No Sale of Data:</strong> We do not sell, rent, trade, or monetize Google user data or personal data under any circumstances.</li>
            <li><strong>No Third-Party Transfer:</strong> We do not transfer or share your Google user data with any third parties, advertisers, or data brokers.</li>
            <li><strong>No Advertising:</strong> Google user data is never used to serve targeted advertisements, marketing campaigns, or retargeting pixels.</li>
            <li><strong>No AI/Machine Learning Model Training:</strong> Google user data is not used to train, retrain, or improve generalized artificial intelligence (AI) or machine learning (ML) models.</li>
          </ul>

          <h2>5. Data Storage & Security</h2>
          <p>
            Our application runs on a private Linux server. OAuth authentication tokens are stored securely in encrypted or restricted-access local files on the server and are refreshed automatically via HTTPS directly with Google's authentication servers. No personal Google user data is sent to external databases, analytics trackers, or cloud storage providers outside Google Cloud infrastructure.
          </p>

          <h2>6. Data Retention & Revocation</h2>
          <p>
            You can revoke our application's access to your Google Account at any time. To revoke permissions:
          </p>
          <ol>
            <li>Visit your <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">Google Account Third-Party Apps Permissions</a> page.</li>
            <li>Select the <strong>Crossroads Tutoring</strong> (or <strong>Stephen Giang</strong>) application.</li>
            <li>Click <strong>Remove Access</strong> (or <strong>Delete all connections</strong>).</li>
          </ol>
          <p>
            Upon revocation, our application will immediately lose all ability to access your Google Calendar, Google Drive, Google Sheets, and Gmail APIs.
          </p>

          <h2>7. Changes to This Privacy Policy</h2>
          <p>
            We may update this Privacy Policy from time to time to reflect modifications in our software or regulatory requirements. Any updates will be posted directly to this page with a revised effective date.
          </p>

          <h2>8. Contact Information</h2>
          <p>
            If you have questions, concerns, or requests regarding this Privacy Policy or the handling of your data, please contact:
          </p>
          <p>
            <strong>Stephen Giang</strong><br />
            Crossroads Tutoring<br />
            Email: <a href="mailto:stepheng753@gmail.com">stepheng753@gmail.com</a><br />
            Host: <code>dev.stepheng753.com</code>
          </p>
        </div>

        <div className="footer">
          &copy; 2026 Stephen Giang — Crossroads Tutoring. All rights reserved.
        </div>
      </div>
    </div>
  );
}
