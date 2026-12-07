// Text of the public legal pages (admin.canzey.com/privacy-policy, /terms,
// /delete-account). Privacy Policy and Terms are copied from the app
// (Canzey repo: lib/presentation/screens/legal/legal_content.dart) and must
// stay the same. DRAFT: the client still has to confirm the legal name,
// contact email and the rest of INFO.
//
// After editing, run:  node client/legal/build.mjs
// It rewrites client/public/{privacy-policy,terms,delete-account}/index.html.

export const INFO = {
  operator: 'Canzey', // TODO(client): legal name of the business
  contactEmail: 'support@canzey.com', // TODO(client): confirm
  country: 'Iraq',
  minimumAge: 18,
  lastUpdated: '7 December 2026',
  emailDeletionDays: 30, // TODO(client): confirm
};

export const privacyPolicy = {
  "title": "Privacy Policy",
  "intro": "This policy explains what information {{operator}} collects when you use the {{operator}} app, why we collect it, and the choices you have. We only collect what we need to run your account, deliver your orders and run our prize draws.",
  "sections": [
    {
      "title": "1. Information you give us",
      "bullets": [
        "Account details: your name, email address and/or phone number, depending on how you sign up.",
        "Profile details you choose to add: profile photo, gender and date of birth.",
        "Delivery details: the name, phone number, city and street address you enter for an order.",
        "Messages you send to our support team."
      ]
    },
    {
      "title": "2. Information created when you use the app",
      "bullets": [
        "Your orders: products, sizes, colours, quantities, prices, delivery and shipment status.",
        "Your draw tickets: ticket numbers, the prize each ticket is for, and whether a ticket won.",
        "Items you save to your favourites.",
        "A notification token for your device, so we can send you order and draw updates."
      ]
    },
    {
      "title": "3. Signing in",
      "paragraphs": [
        "Sign-in is handled by Google Firebase Authentication. If you choose Continue with Google or Continue with Apple, we receive your name and email address from that provider (Apple may give us a private relay address instead). We never see or store your Google or Apple password. Phone sign-in uses a one-time code sent by SMS."
      ]
    },
    {
      "title": "4. How we use your information",
      "paragraphs": [
        "We do not sell your personal information. We do not use it for third-party advertising, and the app contains no advertising or tracking tools."
      ],
      "bullets": [
        "To create and manage your account.",
        "To process, deliver and support your orders.",
        "To issue draw tickets, run the draws fairly and contact winners.",
        "To send you notifications about your orders, tickets and draws. You can turn notifications off at any time in your phone settings.",
        "To keep the app secure and prevent fraud or misuse.",
        "To meet our legal obligations."
      ]
    },
    {
      "title": "5. Draw winners",
      "paragraphs": [
        "When a draw is completed, the winner is shown in the app by first name and the first letter of their last name (for example \"Sara K.\"), together with the winning ticket number. We do not publish a winner's full name, phone number or address."
      ]
    },
    {
      "title": "6. Who we share information with",
      "paragraphs": [
        "We share information only when it is needed to run the service:"
      ],
      "bullets": [
        "Delivery partners, who receive your name, phone number and address to deliver your order.",
        "Google Firebase, which provides sign-in and push notifications.",
        "Apple and Google, when you choose to sign in with them.",
        "Authorities, when the law requires it."
      ]
    },
    {
      "title": "7. Where your information is stored",
      "paragraphs": [
        "Your account, orders and tickets are stored on our secure servers. Saved delivery addresses and your recently viewed items are kept on your own device. Sign-in tokens are kept in your phone's secure storage. Some of our providers, such as Google Firebase, may process data outside {{country}}."
      ]
    },
    {
      "title": "8. How long we keep it",
      "paragraphs": [
        "We keep your account information while your account is open. Order and draw records may be kept for longer where we need them for accounting, legal obligations or to show that draws were run fairly; when you delete your account these records are kept without your name or contact details. Orders that are still on their way keep their delivery address until they are delivered. If you won a draw, the winner is then shown as \"Former customer\"."
      ]
    },
    {
      "title": "9. Your choices and rights",
      "bullets": [
        "See and update your profile at any time in Settings › Profile details.",
        "Delete your account at any time in Settings › Delete account. This removes your profile and sign-in. Live tickets are cancelled. You can also email {{contactEmail}} from your account's email address (or with your sign-up phone number) and we will delete it within {{emailDeletionDays}} days.",
        "Turn off notifications in your phone settings.",
        "Ask us for a copy of your information, or ask a question about it, at {{contactEmail}}."
      ]
    },
    {
      "title": "10. Children",
      "paragraphs": [
        "The app is not meant for children. You must be at least {{minimumAge}} years old to create an account and enter draws. If we learn that we hold information about a child, we will delete it."
      ]
    },
    {
      "title": "11. Security",
      "paragraphs": [
        "We use encrypted connections (HTTPS), secure sign-in and limited staff access to protect your information. No system is perfectly secure, so please keep your phone and sign-in details safe."
      ]
    },
    {
      "title": "12. Changes to this policy",
      "paragraphs": [
        "We may update this policy. When we make important changes we will let you know in the app. The date at the top shows the latest version."
      ]
    },
    {
      "title": "13. Contact us",
      "paragraphs": [
        "Questions about your privacy? Email us at {{contactEmail}}."
      ]
    }
  ]
};

export const terms = {
  "title": "Terms & Conditions",
  "intro": "These terms apply when you use the {{operator}} app to shop and to take part in our prize draws. By creating an account or using the app, you agree to them. Please read them carefully.",
  "sections": [
    {
      "title": "1. Who can use the app",
      "bullets": [
        "You must be at least {{minimumAge}} years old.",
        "We currently deliver orders only within {{country}}.",
        "You may hold one account. The details you give us must be true and up to date.",
        "You are responsible for keeping access to your account safe."
      ]
    },
    {
      "title": "2. Shopping",
      "bullets": [
        "Prices are shown in Iraqi dinars (IQD) and include any discounts shown at checkout.",
        "Product photos are for illustration; colours may look slightly different on your screen.",
        "An order is accepted when you receive an order confirmation. We may cancel an order if a product is out of stock, the price was shown in error or we suspect misuse; if you have paid, you will be refunded.",
        "We deliver to the address you enter. Delivery times are estimates.",
        "If an item arrives damaged or wrong, contact us within 7 days of delivery and we will help put it right."
      ]
    },
    {
      "title": "3. Prize draws: how entry works",
      "paragraphs": [
        "Some products are linked to a prize draw (\"campaign\"). These rules are the official rules for every draw in the app, together with the details shown on each prize's page."
      ],
      "bullets": [
        "Buying a product linked to a prize gives you one ticket for that prize for each unit bought.",
        "Where the app offers it, you can choose to donate a unit at checkout instead of having it delivered; a donated unit gives you two tickets.",
        "Each prize has a fixed number of tickets. A prize may also limit how many tickets one person can hold; the limit is shown on the prize's page.",
        "Your tickets appear in the Tickets tab with a unique ticket number.",
        "Tickets cannot be transferred, sold or exchanged for money."
      ]
    },
    {
      "title": "4. Prize draws: choosing the winner",
      "bullets": [
        "A draw takes place when all of its tickets have been sold, or on the draw date shown on the prize's page.",
        "One winning ticket is chosen at random from all the tickets issued for that prize. Every ticket has an equal chance.",
        "The winner is shown in the app and notified by push notification. We will contact the winner using the details on their account.",
        "If we cannot reach a winner within 30 days, or the winner does not meet these terms, we may choose another winning ticket at random.",
        "The prize is as described on the prize's page. It cannot be swapped for cash or another item unless we offer this. Winners may need to show identification before receiving a prize.",
        "Any taxes or fees that apply to a prize are the winner's responsibility unless we say otherwise."
      ]
    },
    {
      "title": "5. Changes to a draw",
      "paragraphs": [
        "If a draw cannot go ahead (for example because of fraud, a technical fault or circumstances outside our control), we may move the draw date, replace the prize with one of equal or greater value, or cancel the draw. If a draw is cancelled, you keep the products you bought and we will tell you what happens to your tickets."
      ]
    },
    {
      "title": "6. Apple and Google",
      "paragraphs": [
        "The prize draws are run only by {{operator}}. Apple Inc. and Google LLC are not sponsors of, and are in no way involved in, these draws or their prizes."
      ]
    },
    {
      "title": "7. Fair use",
      "bullets": [
        "Do not create more than one account, use someone else's details, or try to get tickets in a way these terms do not allow.",
        "Do not try to interfere with the app, its draws or other users.",
        "If you break these terms we may cancel your tickets, cancel orders or close your account."
      ]
    },
    {
      "title": "8. Deleting your account",
      "paragraphs": [
        "You can delete your account at any time in Settings › Delete account. Tickets in draws that have not happened yet are cancelled and are not refunded. Orders that are already on their way will still be delivered."
      ]
    },
    {
      "title": "9. Our responsibility",
      "paragraphs": [
        "We work hard to keep the app available and accurate, but we cannot promise it will always be free of errors or interruptions. As far as the law allows, we are not responsible for losses that we could not reasonably foresee. Nothing in these terms limits your rights as a consumer under the law."
      ]
    },
    {
      "title": "10. Changes to these terms",
      "paragraphs": [
        "We may update these terms. When we make important changes we will let you know in the app. The date at the top shows the latest version."
      ]
    },
    {
      "title": "11. Law",
      "paragraphs": [
        "These terms are governed by the laws of {{country}}."
      ]
    },
    {
      "title": "12. Contact us",
      "paragraphs": [
        "Questions about these terms or a draw? Email us at {{contactEmail}}."
      ]
    }
  ]
};

export const deleteAccount = {
  "title": "Delete your Canzey account",
  "intro": "You can delete your {{operator}} account and its personal data at any time. This page explains how, and what is removed and kept.",
  "sections": [
    {
      "title": "Delete it in the app",
      "bullets": [
        "Open the {{operator}} app and sign in.",
        "Go to Settings › Delete account.",
        "Read what happens, tick the confirmation and tap Delete my account."
      ]
    },
    {
      "title": "Or ask us by email",
      "paragraphs": [
        "If you can no longer use the app, email {{contactEmail}} from the email address on your account, or tell us the phone number you signed up with. We will confirm the request and delete the account within {{emailDeletionDays}} days."
      ]
    },
    {
      "title": "What is deleted",
      "bullets": [
        "Your profile: name, email address, phone number, profile photo, gender and date of birth.",
        "Your sign-in (your {{operator}} login, including Google, Apple or phone sign-in). You will not be able to log in to this account again.",
        "Your notification inbox, credits and the notification token for your phone.",
        "Tickets in draws that have not happened yet. They are cancelled and not refunded.",
        "Delivery addresses on orders that are finished (delivered or cancelled).",
        "Saved addresses, favourites and recently viewed items are kept only on your phone; uninstalling the app removes them."
      ]
    },
    {
      "title": "What is kept",
      "bullets": [
        "Records of your orders (products, prices, dates and status) and of past draws, without your name or contact details. We keep these for accounting, legal obligations and to show that draws were run fairly.",
        "Orders that are still being prepared or are on their way will still be delivered. Their delivery name, phone number and address are kept only until the order is delivered or cancelled, then removed.",
        "If one of your tickets won a draw, the winning ticket number stays in the list of past winners, shown as \"Former customer\"."
      ]
    },
    {
      "title": "Signing up again",
      "paragraphs": [
        "Deleting your account frees your email address and phone number, so you can create a new account with them later. A new account starts empty: deleted tickets and history cannot be restored."
      ]
    },
    {
      "title": "Questions",
      "paragraphs": [
        "Email us at {{contactEmail}}."
      ]
    }
  ]
};
