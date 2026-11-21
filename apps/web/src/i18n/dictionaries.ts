let generatedTranslations: Record<string, { hi: string; gu: string }> | null =
  null;

export async function loadGeneratedTranslations(): Promise<void> {
  if (generatedTranslations) return;
  try {
    const mod = await import("./jsx-translations.json");
    generatedTranslations = (mod.default ?? mod) as Record<
      string,
      { hi: string; gu: string }
    >;
  } catch {
    generatedTranslations = {};
  }
}

export const locales = ["en", "hi", "gu"] as const;
export type Locale = (typeof locales)[number];

export const languageNames: Record<Locale, string> = {
  en: "English",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
};

export function isLocale(value: string | undefined): value is Locale {
  return value === "en" || value === "hi" || value === "gu";
}

export const translations = {
  "Normal trip": { hi: "सामान्य यात्रा", gu: "સામાન્ય મુસાફરી" },
  "Normal trips": { hi: "सामान्य यात्राएँ", gu: "સામાન્ય મુસાફરીઓ" },
  "Tour package": { hi: "टूर पैकेज", gu: "ટૂર પેકેજ" },
  "Tour packages": { hi: "टूर पैकेज", gu: "ટૂર પેકેજ" },
  "Normal trips & tour packages": { hi: "सामान्य यात्राएँ और टूर पैकेज", gu: "સામાન્ય મુસાફરીઓ અને ટૂર પેકેજ" },
  "Add normal trip or tour package": { hi: "सामान्य यात्रा या टूर पैकेज जोड़ें", gu: "સામાન્ય મુસાફરી અથવા ટૂર પેકેજ ઉમેરો" },
  "Recent updates": { hi: "हाल के अपडेट", gu: "તાજેતરના અપડેટ્સ" },
  "Latest activity across bookings, cancellations, trips, and tours.": { hi: "बुकिंग, रद्दीकरण, यात्राओं और टूर पैकेज की नवीनतम गतिविधियाँ।", gu: "બુકિંગ, રદ, મુસાફરી અને ટૂર પેકેજની તાજેતરની પ્રવૃત્તિઓ." },
  "View all activity & bookings": { hi: "सभी गतिविधि और बुकिंग देखें", gu: "બધી પ્રવૃત્તિ અને બુકિંગ જુઓ" },
  "View all cancellations": { hi: "सभी रद्दीकरण देखें", gu: "બધા રદ થયેલા જુઓ" },
  "View all normal trips": { hi: "सभी सामान्य यात्राएँ देखें", gu: "બધી સામાન્ય મુસાફરીઓ જુઓ" },
  "View all tour packages": { hi: "सभी टूर पैकेज देखें", gu: "બધા ટૂર પેકેજ જુઓ" },
  "No recent updates found": { hi: "कोई हालिया अपडेट नहीं मिला", gu: "કોઈ તાજેતરના અપડેટ મળ્યા નથી" },
  "Updates will appear here as bookings, cancellations, trips, and tours are created.": { hi: "जैसे ही बुकिंग, रद्दीकरण, यात्राएँ और टूर बनाए जाएँगे, अपडेट यहाँ दिखाई देंगे।", gu: "બુકિંગ, રદ, મુસાફરી અને ટૂર બનશે તેમ અહીં અપડેટ્સ દેખાશે." },
  "All statuses": { hi: "सभी स्थितियाँ", gu: "બધી સ્થિતિઓ" },
  "Confirmed": { hi: "पुष्टीकृत", gu: "કન્ફર્મ થયેલ" },
  "Cancelled": { hi: "रद्द", gu: "રદ થયેલ" },
  "Past trip": { hi: "पिछली यात्रा", gu: "ભૂતકાળની મુસાફરી" },
  "Delayed": { hi: "विलंबित", gu: "વિલંબિત" },
  "DELAYED": { hi: "विलंबित", gu: "વિલંબિત" },
  "Trip type": { hi: "यात्रा का प्रकार", gu: "મુસાફરીનો પ્રકાર" },
  "All trip types": { hi: "सभी प्रकार", gu: "બધા પ્રકાર" },
  "Trip or tour package": { hi: "यात्रा या टूर पैकेज", gu: "મુસાફરી અથવા ટૂર પેકેજ" },
  "filter active": { hi: "फ़िल्टर सक्रिय", gu: "ફિલ્ટર સક્રિય" },
  "filters active": { hi: "फ़िल्टर सक्रिय", gu: "ફિલ્ટર્સ સક્રિય" },
  "All normal trips & tour packages": { hi: "सभी सामान्य यात्राएँ और टूर पैकेज", gu: "બધી સામાન્ય મુસાફરીઓ અને ટૂર પેકેજ" },
  "View normal trip": { hi: "सामान्य यात्रा देखें", gu: "સામાન્ય મુસાફરી જુઓ" },
  "View tour package": { hi: "टूर पैकेज देखें", gu: "ટૂર પેકેજ જુઓ" },
  "Price adjustments": { hi: "किराये में बदलाव", gu: "ભાડામાં ફેરફાર" },
  "Set the discount and GST before issuing the ticket": { hi: "टिकट जारी करने से पहले छूट और जीएसटी तय करें", gu: "ટિકિટ આપતા પહેલાં છૂટ અને જીએસટી નક્કી કરો" },
  "Discount type": { hi: "छूट का प्रकार", gu: "છૂટનો પ્રકાર" },
  "No discount": { hi: "कोई छूट नहीं", gu: "કોઈ છૂટ નહીં" },
  "Percentage off": { hi: "प्रतिशत छूट", gu: "ટકાવારી છૂટ" },
  "Amount off": { hi: "राशि की छूट", gu: "રકમની છૂટ" },
  "Set final price": { hi: "अंतिम कीमत तय करें", gu: "અંતિમ કિંમત નક્કી કરો" },
  "Final price (₹)": { hi: "अंतिम कीमत (₹)", gu: "અંતિમ કિંમત (₹)" },
  "No GST for this booking": { hi: "इस बुकिंग पर जीएसटी नहीं", gu: "આ બુકિંગ પર જીએસટી નહીં" },
  "Discounts are unavailable because the agency limit is zero.": { hi: "एजेंसी की सीमा शून्य है, इसलिए छूट उपलब्ध नहीं है।", gu: "એજન્સીની મર્યાદા શૂન્ય છે, તેથી છૂટ ઉપલબ્ધ નથી." },
  "This price exceeds the agency discount limit. Adjust the discount or final price.": { hi: "यह कीमत एजेंसी की छूट सीमा से बाहर है। छूट या अंतिम कीमत बदलें।", gu: "આ કિંમત એજન્સીની છૂટ મર્યાદાની બહાર છે. છૂટ અથવા અંતિમ કિંમત બદલો." },
  "Final price cannot exceed the original total.": { hi: "अंतिम कीमत मूल कुल राशि से अधिक नहीं हो सकती।", gu: "અંતિમ કિંમત મૂળ કુલ રકમથી વધુ હોઈ શકતી નથી." },
  "Discount cannot exceed the fare.": { hi: "छूट किराये से अधिक नहीं हो सकती।", gu: "છૂટ ભાડાથી વધુ હોઈ શકતી નથી." },
  "Fare summary": { hi: "किराये का विवरण", gu: "ભાડાનો સારાંશ" },
  "Final price": { hi: "अंतिम कीमत", gu: "અંતિમ કિંમત" },
  "Record money received now, or collect it later": { hi: "अभी मिली राशि दर्ज करें या बाद में लें", gu: "હમણાં મળેલી રકમ નોંધો અથવા પછી વસૂલો" },
  "A staff member with payment access can record money received later.": { hi: "भुगतान की अनुमति वाला कर्मचारी मिली राशि बाद में दर्ज कर सकता है।", gu: "ચુકવણીની મંજૂરી ધરાવતો કર્મચારી મળેલી રકમ પછી નોંધાવી શકે છે." },
  "This records a payment made to your team. It does not charge the customer online.": { hi: "यह आपकी टीम को मिले भुगतान का रिकॉर्ड है। ग्राहक से ऑनलाइन राशि नहीं ली जाती।", gu: "આ તમારી ટીમને મળેલી ચુકવણીની નોંધ છે. ગ્રાહક પાસેથી ઑનલાઇન રકમ લેવાતી નથી." },
  "Name pending": { hi: "नाम बाकी है", gu: "નામ બાકી છે" },
  "Details pending": { hi: "विवरण बाकी है", gu: "વિગતો બાકી છે" },
  "Amount in INR": { hi: "राशि रुपये में", gu: "રકમ રૂપિયામાં" },
  "Page not found": { hi: "पृष्ठ नहीं मिला", gu: "પાનું મળ્યું નથી" },
  "The tools behind": {
    hi: "हर यात्रा के पीछे के",
    gu: "દરેક મુસાફરી પાછળનાં",
  },
  "every departure": { hi: "ज़रूरी साधन", gu: "જરૂરી સાધનો" },
  "Start with the workflows your team uses most. Explore the full set whenever you are ready.":
    {
      hi: "अपनी टीम के सबसे अधिक उपयोग वाले कामों से शुरू करें। तैयार होने पर सभी सुविधाएँ देखें।",
      gu: "તમારી ટીમ સૌથી વધુ વાપરે છે તે કામોથી શરૂઆત કરો. તૈયાર હો ત્યારે બધી સુવિધાઓ જુઓ.",
    },
  "Explore feature": { hi: "सुविधा देखें", gu: "સુવિધા જુઓ" },
  "Subscription confirmed. Welcome aboard!": {
    hi: "सदस्यता पक्की हुई। आपका स्वागत है!",
    gu: "સબ્સ્ક્રિપ્શન પુષ્ટિ થયું. આપનું સ્વાગત છે!",
  },
  "We couldn't add you. Please try again.": {
    hi: "हम आपको जोड़ नहीं सके। कृपया फिर प्रयास करें।",
    gu: "અમે તમને ઉમેરી શક્યા નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  "Contact support": {
    hi: "सहायता से संपर्क करें",
    gu: "સહાયતા માટે સંપર્ક કરો",
  },
  "Route not found": { hi: "रास्ता नहीं मिला", gu: "માર્ગ મળ્યો નથી" },
  "This stop isn't on the map.": {
    hi: "यह ठिकाना नक्शे पर नहीं है।",
    gu: "આ સ્થાન નકશામાં નથી.",
  },
  "The page may have moved, or the address may be incorrect. Let's get you back to the Traos home page.":
    {
      hi: "यह पृष्ठ दूसरी जगह चला गया हो सकता है या पता गलत हो सकता है। आइए आपको Traos के मुख्य पृष्ठ पर वापस ले चलें।",
      gu: "આ પાનું ખસેડાયું હોઈ શકે છે અથવા સરનામું ખોટું હોઈ શકે છે. ચાલો તમને Traosના મુખ્ય પાનાં પર પાછા લઈ જઈએ.",
    },
  "Back to home": { hi: "मुख्य पृष्ठ पर लौटें", gu: "મુખ્ય પાનાં પર પાછા જાઓ" },
  "Returning home in": {
    hi: "मुख्य पृष्ठ पर वापसी",
    gu: "મુખ્ય પાનાં પર પાછા જશો",
  },
  "Find your way back": {
    hi: "वापसी का रास्ता खोजें",
    gu: "પાછા જવાનો માર્ગ શોધો",
  },
  "Last updated 6 November 2026": {
    hi: "अंतिम अपडेट 6 नवंबर 2026",
    gu: "છેલ્લે અપડેટ 6 નવેમ્બર 2026",
  },
  "DigolTech provides Traos. For questions about how your information is handled, please":
    {
      hi: "डिगोलटेक Traos उपलब्ध कराता है। आपकी जानकारी कैसे संभाली जाती है, इससे जुड़े सवालों के लिए कृपया",
      gu: "ડિગોલટેક Traos પ્રદાન કરે છે. તમારી માહિતી કેવી રીતે સંભાળવામાં આવે છે તે અંગેના પ્રશ્નો માટે કૃપા કરીને",
    },
  "We use service providers for hosting, database storage, transactional email and subscription payments. Messaging providers receive contact details when an agency uses a configured SMS or WhatsApp feature. Authorized agency staff can access information for their agency according to their permissions. Contact us for current provider and data location details.":
    {
      hi: "हम होस्टिंग, डेटाबेस संग्रहण, लेनदेन संबंधी ईमेल और सदस्यता भुगतान के लिए सेवा प्रदाताओं का उपयोग करते हैं। एजेंसी के SMS या WhatsApp सुविधा इस्तेमाल करने पर संदेश प्रदाताओं को संपर्क विवरण मिलते हैं। अधिकृत एजेंसी कर्मचारी अपनी अनुमतियों के अनुसार अपनी एजेंसी की जानकारी देख सकते हैं। मौजूदा प्रदाताओं और डेटा के स्थान की जानकारी के लिए हमसे संपर्क करें।",
      gu: "અમે હોસ્ટિંગ, ડેટાબેઝ સંગ્રહ, વ્યવહાર સંબંધિત ઈમેલ અને સબ્સ્ક્રિપ્શન ચુકવણી માટે સેવા પ્રદાતાઓનો ઉપયોગ કરીએ છીએ. એજન્સી ગોઠવેલી SMS અથવા WhatsApp સુવિધા વાપરે ત્યારે મેસેજિંગ પ્રદાતાઓને સંપર્ક વિગતો મળે છે. અધિકૃત એજન્સી કર્મચારીઓ તેમની પરવાનગી મુજબ પોતાની એજન્સીની માહિતી જોઈ શકે છે. હાલના પ્રદાતાઓ અને ડેટાના સ્થાનની વિગતો માટે અમારો સંપર્ક કરો.",
    },
  "We keep information while it is needed to provide the service, support bookings and accounts, resolve requests, and meet applicable record keeping obligations. Contact us for details about a particular record.":
    {
      hi: "हम जानकारी को सेवा देने, बुकिंग और खातों को संभालने, अनुरोधों का निपटारा करने और लागू रिकॉर्ड रखने के दायित्व पूरे करने के लिए आवश्यक अवधि तक रखते हैं। किसी विशेष रिकॉर्ड के बारे में जानकारी के लिए हमसे संपर्क करें।",
      gu: "સેવા પૂરી પાડવા, બુકિંગ અને ખાતાઓ સંભાળવા, વિનંતીઓ ઉકેલવા અને લાગુ પડતી રેકોર્ડ રાખવાની જવાબદારીઓ પૂરી કરવા જરૂરી હોય ત્યાં સુધી અમે માહિતી રાખીએ છીએ. કોઈ ચોક્કસ રેકોર્ડની વિગતો માટે અમારો સંપર્ક કરો.",
    },
  "You may ask for access, correction, or deletion of personal data, withdraw consent where processing relies on consent, nominate another person to exercise applicable rights, or raise a grievance by":
    {
      hi: "आप व्यक्तिगत डेटा तक पहुँच, सुधार या हटाने का अनुरोध कर सकते हैं, सहमति पर आधारित उपयोग के लिए सहमति वापस ले सकते हैं, लागू अधिकारों के प्रयोग के लिए किसी अन्य व्यक्ति को नामित कर सकते हैं या शिकायत दर्ज कर सकते हैं। इसके लिए",
      gu: "તમે વ્યક્તિગત ડેટાની ઍક્સેસ, સુધારો અથવા કાઢી નાખવાની વિનંતી કરી શકો છો, સંમતિ આધારિત પ્રક્રિયા માટે સંમતિ પાછી ખેંચી શકો છો, લાગુ અધિકારો વાપરવા માટે બીજી વ્યક્તિને નિયુક્ત કરી શકો છો અથવા ફરિયાદ કરી શકો છો. તેના માટે",
    },
  "contacting us": { hi: "हमसे संपर्क करें", gu: "અમારો સંપર્ક કરો" },
  "Cookies and preferences": {
    hi: "कुकीज़ और प्राथमिकताएँ",
    gu: "કૂકીઝ અને પસંદગીઓ",
  },
  "The site uses cookies for account sessions and language selection. It stores display preferences in your browser so your chosen appearance is remembered. You can clear these through your browser settings, though signing in or saved preferences may be affected.":
    {
      hi: "साइट खाते के सत्र और भाषा चुनने के लिए कुकीज़ का उपयोग करती है। चुनी हुई दिखावट याद रखने के लिए प्रदर्शन की प्राथमिकताएँ आपके ब्राउज़र में रखी जाती हैं। आप इन्हें ब्राउज़र सेटिंग से हटा सकते हैं, लेकिन इससे साइन इन या सहेजी गई प्राथमिकताएँ प्रभावित हो सकती हैं।",
      gu: "સાઇટ ખાતાના સત્રો અને ભાષા પસંદગી માટે કૂકીઝ વાપરે છે. તમારી પસંદ કરેલી દેખાવની ગોઠવણ યાદ રહે તે માટે પસંદગીઓ બ્રાઉઝરમાં સંગ્રહિત થાય છે. તમે બ્રાઉઝર સેટિંગ્સમાંથી તેને દૂર કરી શકો છો, પરંતુ તેનાથી સાઇન ઇન અથવા સાચવેલી પસંદગીઓ પર અસર થઈ શકે છે.",
    },
  "Changes to this notice": {
    hi: "इस सूचना में बदलाव",
    gu: "આ સૂચનામાં ફેરફારો",
  },
  "We may update this page when the service or our data practices change. The date at the top shows when this page was last updated.":
    {
      hi: "सेवा या डेटा से जुड़ी हमारी प्रक्रियाएँ बदलने पर हम इस पृष्ठ को अपडेट कर सकते हैं। ऊपर दी गई तारीख इस पृष्ठ के अंतिम अपडेट की है।",
      gu: "સેવા અથવા અમારી ડેટા પ્રક્રિયાઓ બદલાય ત્યારે અમે આ પાનું અપડેટ કરી શકીએ છીએ. ઉપરની તારીખ આ પાનું છેલ્લે ક્યારે અપડેટ થયું તે બતાવે છે.",
    },
  "Mobile number": { hi: "मोबाइल नंबर", gu: "મોબાઇલ નંબર" },
  "Enter a valid name using letters.": {
    hi: "अक्षरों से सही नाम दर्ज करें।",
    gu: "અક્ષરોમાં માન્ય નામ દાખલ કરો.",
  },
  "Enter a valid email address.": {
    hi: "सही ईमेल पता दर्ज करें।",
    gu: "માન્ય ઈમેલ સરનામું દાખલ કરો.",
  },
  "Enter a valid mobile number with 10 to 15 digits.": {
    hi: "10 से 15 अंकों वाला सही मोबाइल नंबर दर्ज करें।",
    gu: "10 થી 15 અંકોનો માન્ય મોબાઇલ નંબર દાખલ કરો.",
  },
  "Enter a subject with 3 to 150 characters.": {
    hi: "3 से 150 अक्षरों का विषय दर्ज करें।",
    gu: "3 થી 150 અક્ષરોનો વિષય દાખલ કરો.",
  },
  "Enter a message with 10 to 5000 characters.": {
    hi: "10 से 5000 अक्षरों का संदेश दर्ज करें।",
    gu: "10 થી 5000 અક્ષરોનો સંદેશ દાખલ કરો.",
  },
  "Add traveller information now or finish the primary contact details before issuing tickets.":
    {
      hi: "यात्री का विवरण अभी जोड़ें या टिकट जारी करने से पहले प्राथमिक संपर्क का विवरण पूरा करें।",
      gu: "મુસાફરની વિગતો હમણાં ઉમેરો અથવા ટિકિટ જારી કરતા પહેલાં પ્રાથમિક સંપર્કની વિગતો પૂરી કરો.",
    },
  "Add primary traveller details later": {
    hi: "प्राथमिक यात्री का विवरण बाद में जोड़ें",
    gu: "પ્રાથમિક મુસાફરની વિગતો પછી ઉમેરો",
  },
  "The primary contact form will appear before tickets are issued. A valid phone number is required then.":
    {
      hi: "टिकट जारी करने से पहले प्राथमिक संपर्क का फ़ॉर्म दिखाई देगा। तब एक मान्य फ़ोन नंबर आवश्यक होगा।",
      gu: "ટિકિટ જારી થાય તે પહેલાં પ્રાથમિક સંપર્કનું ફોર્મ દેખાશે. ત્યારે માન્ય ફોન નંબર જરૂરી રહેશે.",
    },
  "Complete primary traveller details": {
    hi: "प्राथमिक यात्री का विवरण पूरा करें",
    gu: "પ્રાથમિક મુસાફરની વિગતો પૂરી કરો",
  },
  "Enter the primary contact phone number before issuing tickets. Other fields are optional.":
    {
      hi: "टिकट जारी करने से पहले प्राथमिक संपर्क का फ़ोन नंबर दर्ज करें। अन्य फ़ील्ड वैकल्पिक हैं।",
      gu: "ટિકિટ જારી કરતા પહેલાં પ્રાથમિક સંપર્કનો ફોન નંબર દાખલ કરો. અન્ય ક્ષેત્રો વૈકલ્પિક છે.",
    },
  "Close primary traveller details": {
    hi: "प्राथमिक यात्री का विवरण बंद करें",
    gu: "પ્રાથમિક મુસાફરની વિગતો બંધ કરો",
  },
  "Back to review": { hi: "समीक्षा पर वापस जाएँ", gu: "સમીક્ષા પર પાછા જાઓ" },
  "Save details & issue tickets": {
    hi: "विवरण सहेजें और टिकट जारी करें",
    gu: "વિગતો સાચવો અને ટિકિટ જારી કરો",
  },
  "Primary contact details will be requested before tickets are issued.": {
    hi: "टिकट जारी करने से पहले प्राथमिक संपर्क का विवरण माँगा जाएगा।",
    gu: "ટિકિટ જારી કરતા પહેલાં પ્રાથમિક સંપર્કની વિગતો માંગવામાં આવશે.",
  },
  More: { hi: "और", gu: "વધુ" },
  "Select all rows on this page": {
    hi: "इस पृष्ठ की सभी पंक्तियाँ चुनें",
    gu: "આ પાનાની બધી પંક્તિઓ પસંદ કરો",
  },
  "Select row": { hi: "पंक्ति चुनें", gu: "પંક્તિ પસંદ કરો" },
  "Branch team": { hi: "शाखा की टीम", gu: "શાખાની ટીમ" },
  "View the people assigned to this operating location.": {
    hi: "इस संचालन स्थान पर नियुक्त लोगों को देखें।",
    gu: "આ કાર્યસ્થળે સોંપાયેલા લોકોને જુઓ.",
  },
  "View team members": { hi: "टीम के सदस्य देखें", gu: "ટીમના સભ્યો જુઓ" },
  "Edit vehicle": { hi: "वाहन संपादित करें", gu: "વાહન સંપાદિત કરો" },
  "New vehicle": { hi: "नया वाहन", gu: "નવું વાહન" },
  "Trip details": { hi: "यात्रा का विवरण", gu: "મુસાફરીની વિગતો" },
  Pricing: { hi: "मूल्य", gu: "કિંમત" },
  "Start your workspace": {
    hi: "अपना वर्कस्पेस शुरू करें",
    gu: "તમારું વર્કસ્પેસ શરૂ કરો",
  },
  "Talk to sales": { hi: "सेल्स से बात करें", gu: "સેલ્સ સાથે વાત કરો" },
  "Book a demo": { hi: "डेमो बुक करें", gu: "ડેમો બુક કરો" },
  "Start your free month": {
    hi: "अपना निःशुल्क महीना शुरू करें",
    gu: "તમારો મફત મહિનો શરૂ કરો",
  },
  "First month free for new agencies": {
    hi: "नई एजेंसियों के लिए पहला महीना निःशुल्क",
    gu: "નવી એજન્સીઓ માટે પહેલો મહિનો મફત",
  },
  "We reply within one working day.": {
    hi: "हम एक कार्य दिवस के भीतर उत्तर देते हैं।",
    gu: "અમે એક કાર્યદિવસમાં જવાબ આપીએ છીએ.",
  },
  "What do you need help with?": {
    hi: "आपको किस चीज़ में मदद चाहिए?",
    gu: "તમને શેમાં મદદ જોઈએ છે?",
  },
  "Built for the people behind every departure.": {
    hi: "हर यात्रा के पीछे खड़े लोगों के लिए बनाया गया।",
    gu: "દરેક પ્રવાસ પાછળ ઊભા થયેલા લોકો માટે બનાવેલું.",
  },
  "The operating system for bus operators and travel agencies. Built by DigolTech for the teams behind every departure.":
    {
      hi: "बस ऑपरेटरों और ट्रैवल एजेंसियों के लिए ऑपरेटिंग सिस्टम। हर यात्रा के पीछे खड़ी टीमों के लिए डिगोल टेक द्वारा निर्मित।",
      gu: "બસ ઓપરેટરો અને ટ્રાવેલ એજન્સીઓ માટે ઓપરેટિંગ સિસ્ટમ. દરેક પ્રવાસ પાછળ ઊભી ટીમો માટે ડિગોલ ટેક દ્વારા બનાવેલું.",
    },
  "Operations notes for your team.": {
    hi: "आपकी टीम के लिए ऑपरेशन नोट्स।",
    gu: "તમારી ટીમ માટે ઓપરેશન નોંધો.",
  },
  "Product releases and practical ideas for running routes, bookings and branches. Sent only when you opt in.":
    {
      hi: "रूट, बुकिंग और शाखाएँ चलाने के लिए उत्पाद अपडेट और व्यावहारिक विचार। केवल आपके सहमति से भेजे जाते हैं।",
      gu: "રૂટ, બુકિંગ અને શાખાઓ ચલાવવા માટે પ્રોડક્ટ અપડેટ અને ઉપયોગી વિચાર. ફક્ત તમારી સંમતિથી મોકલાય છે.",
    },
  "Include the best email address for a reply, plus how many branches and services you run. For a personal data request, use the dedicated request page linked below.":
    {
      hi: "उत्तर के लिए सबसे अच्छा ईमेल पता दें, साथ ही यह बताएं कि आप कितनी शाखाएँ और सेवाएँ चलाते हैं। व्यक्तिगत डेटा अनुरोध के लिए नीचे दिए गए अनुरोध पृष्ठ का उपयोग करें।",
      gu: "જવાબ માટે સાચો ઈમેલ સરનામો આપો, અને કેટલી શાખાઓ અને સેવાઓ ચલાવો છે તે પણ જણાવો. વ્યક્તિગત ડેટા વિનંતી માટે નીચે આપેલ વિનંતી પાનો વાપરો.",
    },
  Trip: { hi: "यात्रा", gu: "મુસાફરી" },
  Bus: { hi: "बस", gu: "બસ" },
  Route: { hi: "मार्ग", gu: "રસ્તો" },
  Booking: { hi: "बुकिंग", gu: "બુકિંગ" },
  Passenger: { hi: "यात्री", gu: "પ્રવાસી" },
  Driver: { hi: "चालक", gu: "ચાલક" },
  Agency: { hi: "एजेंसी", gu: "એજન્સી" },
  Branch: { hi: "शाखा", gu: "શાખા" },
  Agent: { hi: "एजेंट", gu: "એજન્ટ" },
  Page: { hi: "पृष्ठ", gu: "પાનું" },
  "Jump to a workspace page": {
    hi: "कार्यक्षेत्र पृष्ठ पर जाएँ",
    gu: "કાર્યસ્થળ પાના પર જાઓ",
  },
  "Open workspace page": {
    hi: "कार्यक्षेत्र पृष्ठ खोलें",
    gu: "કાર્યસ્થળ પાનું ખોલો",
  },
  "Searching records…": {
    hi: "रिकॉर्ड खोजे जा रहे हैं…",
    gu: "રેકોર્ડ શોધી રહ્યા છીએ…",
  },
  "No matching records": {
    hi: "कोई मेल खाता रिकॉर्ड नहीं",
    gu: "કોઈ મેળ ખાતો રેકોર્ડ નથી",
  },
  "Search bookings, passengers, trips, buses, routes…": {
    hi: "बुकिंग, यात्री, यात्राएँ, बस, मार्ग खोजें…",
    gu: "બુકિંગ, પ્રવાસી, મુસાફરી, બસ, રસ્તા શોધો…",
  },
  "No bookings, passengers, trips, buses or routes match your search.": {
    hi: "आपकी खोज से कोई बुकिंग, यात्री, यात्रा, बस या मार्ग मेल नहीं खाता।",
    gu: "તમારી શોધ સાથે કોઈ બુકિંગ, પ્રવાસી, મુસાફરી, બસ અથવા રસ્તો મેળ ખાતું નથી.",
  },
  OVERVIEW: { hi: "अवलोकन", gu: "અવલોકન" },
  OPERATIONS: { hi: "संचालन", gu: "કામગીરી" },
  FLEET: { hi: "वाहन बेड़ा", gu: "વાહન ફ્લીટ" },
  PEOPLE: { hi: "लोग", gu: "લોકો" },
  ORGANISATION: { hi: "संगठन", gu: "સંસ્થા" },
  INBOX: { hi: "इनबॉक्स", gu: "ઇનબૉક્સ" },
  ACTIVITY: { hi: "गतिविधि", gu: "પ્રવૃત્તિ" },
  DATA: { hi: "डेटा", gu: "ડેટા" },
  PRIVACY: { hi: "गोपनीयता", gu: "ગોપનીયતા" },
  SETTINGS: { hi: "सेटिंग्स", gu: "સેટિંગ્સ" },
  ACCOUNT: { hi: "खाता", gu: "ખાતું" },
  PLATFORM: { hi: "प्लेटफ़ॉर्म", gu: "પ્લેટફોર્મ" },
  "ACCESS CONTROL": { hi: "पहुँच नियंत्रण", gu: "ઍક્સેસ કંટ્રોલ" },
  FINANCE: { hi: "वित्त", gu: "નાણાકીય" },
  "SEAT LAYOUT": { hi: "सीट लेआउट", gu: "સીટ લેઆઉટ" },
  FILTERS: { hi: "फ़िल्टर", gu: "ફિલ્ટર" },
  TRIP: { hi: "यात्रा", gu: "મુસાફરી" },
  BRANDING: { hi: "ब्रांडिंग", gu: "બ્રાન્ડિંગ" },
  "All buses": { hi: "सभी बसें", gu: "બધી બસો" },
  "All drivers": { hi: "सभी ड्राइवर", gu: "બધા ડ્રાઇવર્સ" },
  "All routes": { hi: "सभी मार्ग", gu: "બધા રસ્તા" },
  "All trips": { hi: "सभी यात्राएँ", gu: "બધી મુસાફરીઓ" },
  "All agencies": { hi: "सभी एजेंसियाँ", gu: "બધી એજન્સીઓ" },
  "All branches": { hi: "सभी शाखाएँ", gu: "બધી શાખાઓ" },
  "All customers": { hi: "सभी ग्राहक", gu: "બધા ગ્રાહકો" },
  "All notifications": { hi: "सभी सूचनाएँ", gu: "બધી સૂચનાઓ" },
  Operations: { hi: "संचालन", gu: "કામગીરી" },
  Schedule: { hi: "समय सारणी", gu: "સમયસરણી" },
  "Your next scheduled departures.": {
    hi: "आपकी अगली निर्धारित यात्राएँ।",
    gu: "તમારી આગલી નિયોજિત મુસાફરીઓ.",
  },
  "Your latest bookings at a glance.": {
    hi: "आपके नवीनतम बुकिंग एक नज़र में।",
    gu: "તમારી તાજેતરની બુકિંગ એક નજરમાં.",
  },
  "Browse passenger bookings and open a ticket to manage its details.": {
    hi: "यात्री बुकिंग देखें और विवरण प्रबंधित करने के लिए टिकट खोलें।",
    gu: "પ્રવાસી બુકિંગ જુઓ અને વિગતો વ્યવસ્થિત કરવા ટિકિટ ખોલો.",
  },
  "Filter activity": { hi: "गतिविधि फ़िल्टर करें", gu: "પ્રવૃત્તિ ફિલ્ટર કરો" },
  "Activity timeline": { hi: "गतिविधि टाइमलाइन", gu: "પ્રવૃત્તિ સમયરેખા" },
  "EVENT HISTORY": { hi: "घटना इतिहास", gu: "ઘટના ઇતિહાસ" },
  "FLEET PARTNERS": { hi: "वाहन साझेदार", gu: "વાહન ભાગીદારો" },
  "Operator directory": { hi: "ऑपरेटर निर्देशिका", gu: "ઓપરેટર ડિરેક્ટરી" },
  "Add operator": { hi: "ऑपरेटर जोड़ें", gu: "ઓપરેટર ઉમેરો" },
  "Save operator": { hi: "ऑपरेटर सहेजें", gu: "ઓપરેટર સાચવો" },
  "No operator assigned": {
    hi: "कोई ऑपरेटर असाइन नहीं है",
    gu: "કોઈ ઓપરેટર સોંપેલ નથી",
  },
  "Add an operator here, then assign them to one or more buses.": {
    hi: "यहाँ ऑपरेटर जोड़ें, फिर उन्हें एक या अधिक बसों से जोड़ें।",
    gu: "અહીં ઓપરેટર ઉમેરો, પછી તેમને એક અથવા વધુ બસો સાથે જોડો.",
  },
  "Manage the companies or owners responsible for your buses.": {
    hi: "अपनी बसों के लिए ज़िम्मेदार कंपनियों या मालिकों को प्रबंधित करें।",
    gu: "તમારી બસો માટે જવાબદાર કંપનીઓ અથવા માલિકોનું સંચાલન કરો.",
  },
  "No operators yet. Add an operator, then assign it to this bus.": {
    hi: "अभी कोई ऑपरेटर नहीं है। ऑपरेटर जोड़ें, फिर इसे इस बस से जोड़ें।",
    gu: "હજુ કોઈ ઓપરેટર નથી. ઓપરેટર ઉમેરો, પછી તેને આ બસ સાથે જોડો.",
  },
  "Add an operator before assigning buses to them.": {
    hi: "बसें असाइन करने से पहले ऑपरेटर जोड़ें।",
    gu: "બસો સોંપતા પહેલાં ઓપરેટર ઉમેરો.",
  },
  "Unable to add operator": {
    hi: "ऑपरेटर नहीं जोड़ा जा सका",
    gu: "ઓપરેટર ઉમેરી શકાયો નથી",
  },
  "Trip status": { hi: "यात्रा की स्थिति", gu: "મુસાફરીની સ્થિતિ" },
  "Cancel this trip if it will no longer operate.": {
    hi: "यदि यह यात्रा अब संचालित नहीं होगी तो इसे रद्द करें।",
    gu: "જો આ મુસાફરી હવે ચલાવવામાં ન આવે તો તે રદ કરો.",
  },
  "Assigned resources": { hi: "सौंपे गए संसाधन", gu: "ફાળવેલા સાધનો" },
  "Bus & crew": { hi: "बस और चालक दल", gu: "બસ અને ક્રુ" },
  "Route sequence": { hi: "मार्ग क्रम", gu: "રસ્તાનો ક્રમ" },
  "Tour itinerary": { hi: "टूर यात्रा-क्रम", gu: "ટૂર ઇટિનરી" },
  "Day-by-day stops": { hi: "दिन-दिन के पड़ाव", gu: "દરિયેલા સ્ટોપ્સ" },
  Stops: { hi: "पड़ाव", gu: "સ્ટોપ્સ" },
  "Book a trip": { hi: "यात्रा बुक करें", gu: "મુસાફરી બુક કરો" },
  "DATA WORKSPACE": { hi: "डेटा कार्यक्षेत्र", gu: "ડેટા કાર્યસ્થળ" },
  "Move records with confidence": {
    hi: "रिकॉर्ड आत्मविश्वास से स्थानांतरित करें",
    gu: "રેકોર્ડ વિશ્વાસથી સ્થળાંતર કરો",
  },
  "STEP 01": { hi: "चरण 01", gu: "પગલ 01" },
  "STEP 02": { hi: "चरण 02", gu: "પગલ 02" },
  "VALIDATION RESULTS": { hi: "सत्यापन परिणाम", gu: "ચકાસણી પરિણામો" },
  "Choose records": { hi: "रिकॉर्ड चुनें", gu: "રેકોર્ડ પસંદ કરો" },
  "Select the data you want to work with.": {
    hi: "वह डेटा चुनें जिसके साथ आप काम करना चाहते हैं।",
    gu: "તમે કામ કરવા માંગતા હો તે ડેટા પસંદ કરો.",
  },
  "Upload and validate": {
    hi: "अपलोड करें और सत्यापित करें",
    gu: "અપલોડ કરો અને ચકાસો",
  },
  "LAYOUT SETUP": { hi: "लेआउट सेटअप", gu: "લેઆઉટ સેટઅપ" },
  "Choose a bus": { hi: "बस चुनें", gu: "બસ પસંદ કરો" },
  "Plan the passenger seats": {
    hi: "यात्री सीटों की योजना बनाएँ",
    gu: "પ્રવાસી સીટની યોજના કરો",
  },
  "BUS SEAT MAP · FRONT": { hi: "बस सीट मैप · आगे", gu: "બસ સીટ મેપ · આગળ" },
  "Seat plan": { hi: "सीट योजना", gu: "સીટ યોજના" },
  "EDIT SEAT": { hi: "सीट संपादित करें", gu: "સીટ સંપાદિત કરો" },
  "Booking desk": { hi: "बुकिंग डेस्क", gu: "બુકિંગ ડેસ્ક" },
  "Ready to book a trip?": {
    hi: "यात्रा बुक करने के लिए तैयार हैं?",
    gu: "મુસાફરી બુક કરવા તૈયાર છો?",
  },
  "SUPER ADMIN": { hi: "सुपर एडमिन", gu: "સુપર એડમિન" },
  "Agency subscription management": {
    hi: "एजेंसी सदस्यता प्रबंधन",
    gu: "એજન્સી સબ્સ્ક્રિપ્શન વ્યવસ્થાપન",
  },
  "CUSTOMER REQUESTS": { hi: "ग्राहक अनुरोध", gu: "ગ્રાહક વિનંતીઓ" },
  "CANCELLATION & REFUND REPORT": {
    hi: "रद्दीकरण और धनवापसी रिपोर्ट",
    gu: "રદ અને રિફંડ રિપોર્ટ",
  },
  "CANCELLATION REVIEW": { hi: "रद्दीकरण समीक्षा", gu: "રદીकरણ સમીક્ષા" },
  "Recorded activity": { hi: "दर्ज गतिविधि", gu: "નોંધેલી પ્રવૃત્તિ" },
  "REPORT PERIOD": { hi: "रिपोर्ट अवधि", gu: "રિપોર્ટ સમયગાળો" },
  "Filter your overview": {
    hi: "अपना अवलोकन फ़िल्टर करें",
    gu: "તમારું અવલોકન ફિલ્ટર કરો",
  },
  PERFORMANCE: { hi: "प्रदर्शन", gu: "કામગીરી" },
  "CASH FLOW": { hi: "नकद प्रवाह", gu: "રોકડ પ્રવાહ" },
  TRANSACTIONS: { hi: "लेनदेन", gu: "વ્યવહારો" },
  "FINANCE OPERATIONS": { hi: "वित्तीय संचालन", gu: "નાણાકીય કામગીરી" },
  "BOOKING COLLECTIONS": { hi: "बुकिंग संग्रह", gu: "બુકિંગ સંગ્રહ" },
  "AGENCY POLICY": { hi: "एजेंसी नीति", gu: "એજન્સી નીતિ" },
  "ACCOUNT ACTIVITY": { hi: "खाता गतिविधि", gu: "ખાતા પ્રવૃત્તિ" },
  "YOUR DATA, YOUR CONTROL": {
    hi: "आपका डेटा, आपका नियंत्रण",
    gu: "તમારો ડેટા, તમારું નિયંત્રણ",
  },
  "REQUEST HISTORY": { hi: "अनुरोध इतिहास", gu: "વિનંતી ઇતિહાસ" },
  "Recent requests": { hi: "हाल के अनुरोध", gu: "તાજેતરની વિનંતીઓ" },
  "Request your account data": {
    hi: "अपना खाता डेटा मांगें",
    gu: "તમારો ખાતા ડેટા માંગો",
  },
  "Review requests": {
    hi: "अनुरोधों की समीक्षा करें",
    gu: "વિનંતીઓની સમીક્ષા કરો",
  },
  "USER SETTINGS": { hi: "उपयोगकर्ता सेटिंग्स", gu: "વપરાશકર્તા સેટિંગ્સ" },
  "USER PROFILE": { hi: "उपयोगकर्ता प्रोफ़ाइल", gu: "વપરાશકર્તા પ્રોફાઇલ" },
  "AGENCY PROFILE": { hi: "एजेंसी प्रोफ़ाइल", gu: "એજન્સી પ્રોફાઇલ" },
  AGENCY: { hi: "एजेंसी", gu: "એજન્સી" },
  "Business details": { hi: "व्यवसाय विवरण", gu: "વ્યવસાય વિગતો" },
  "Logo and signature": { hi: "लोगो और हस्ताक्षर", gu: "લોગો અને સહી" },
  "GET THINGS DONE": { hi: "काम पूरा करें", gu: "કામ પૂર્ણ કરો" },
  "Quick actions": { hi: "त्वरित कार्य", gu: "ઝડપી કાર્યો" },
  "Your everyday tools, one click away.": {
    hi: "आपके रोज़मर्रा के उपकरण, बस एक क्लिक पर।",
    gu: "તમારા રોજિંદા સાધનો, માત્ર એક ક્લિક દૂર.",
  },
  "AT A GLANCE": { hi: "एक नज़र में", gu: "એક નજરમાં" },
  "Today's overview": { hi: "आज का अवलोकन", gu: "આજનો સારાંશ" },
  "Platform overview": { hi: "प्लेटफ़ॉर्म अवलोकन", gu: "પ્લેટફોર્મનો સારાંશ" },
  "Live totals across the travel network.": {
    hi: "यात्रा नेटवर्क के सभी नवीनतम आँकड़े।",
    gu: "ટ્રાવેલ નેટવર્કના તાજા આંકડા.",
  },
  "Live numbers for your operating scope.": {
    hi: "आपके कार्यक्षेत्र के नवीनतम आँकड़े।",
    gu: "તમારા કાર્યક્ષેત્રના તાજા આંકડા.",
  },
  "Quick booking": { hi: "त्वरित बुकिंग", gu: "ઝડપી બુકિંગ" },
  "Find a trip and reserve seats": {
    hi: "यात्रा खोजें और सीट आरक्षित करें",
    gu: "મુસાફરી શોધો અને બેઠકો બુક કરો",
  },
  "Tickets & bookings": { hi: "टिकट और बुकिंग", gu: "ટિકિટ અને બુકિંગ" },
  "Find tickets and manage bookings": {
    hi: "टिकट खोजें और बुकिंग प्रबंधित करें",
    gu: "ટિકિટ શોધો અને બુકિંગ સંચાલિત કરો",
  },
  "Manage buses": { hi: "बसें प्रबंधित करें", gu: "બસો સંચાલિત કરો" },
  "Keep your fleet ready to travel": {
    hi: "अपने बेड़े को यात्रा के लिए तैयार रखें",
    gu: "તમારો કાફલો મુસાફરી માટે તૈયાર રાખો",
  },
  "Manage trips": { hi: "यात्राएँ प्रबंधित करें", gu: "મુસાફરીઓ સંચાલિત કરો" },
  "Review departures and schedules": {
    hi: "प्रस्थान और समय-सारणी देखें",
    gu: "પ્રસ્થાન અને સમયપત્રક જુઓ",
  },
  "Payments, refunds, and balances": {
    hi: "भुगतान, रिफंड और शेष राशि",
    gu: "ચુકવણી, રિફંડ અને બાકી રકમ",
  },
  "Manage team": { hi: "टीम प्रबंधित करें", gu: "ટીમ સંચાલિત કરો" },
  "Manage staff and branch assignments": {
    hi: "कर्मचारी और शाखा नियुक्तियाँ प्रबंधित करें",
    gu: "કર્મચારીઓ અને શાખાની સોંપણીઓ સંચાલિત કરો",
  },
  "Active buses": { hi: "सक्रिय बसें", gu: "સક્રિય બસો" },
  "Ready for operations": {
    hi: "संचालन के लिए तैयार",
    gu: "કામગીરી માટે તૈયાર",
  },
  "Review agencies across the platform": {
    hi: "प्लेटफ़ॉर्म की एजेंसियाँ देखें",
    gu: "પ્લેટફોર્મની એજન્સીઓ જુઓ",
  },
  "Review operating locations": {
    hi: "संचालन स्थान देखें",
    gu: "કામગીરીના સ્થળો જુઓ",
  },
  "Across the platform": {
    hi: "पूरे प्लेटफ़ॉर्म पर",
    gu: "સમગ્ર પ્લેટફોર્મ પર",
  },
  Employees: { hi: "कर्मचारी", gu: "કર્મચારીઓ" },
  "Agency owner": { hi: "एजेंसी मालिक", gu: "એજન્સી માલિક" },
  "Branch admin": { hi: "शाखा प्रशासक", gu: "શાખા સંચાલક" },
  Employee: { hi: "कर्मचारी", gu: "કર્મચારી" },
  "Employee (default)": { hi: "कर्मचारी (डिफ़ॉल्ट)", gu: "કર્મચારી (ડિફોલ્ટ)" },
  Team: { hi: "टीम", gu: "ટીમ" },
  "Team member": { hi: "टीम सदस्य", gu: "ટીમ સભ્ય" },
  "Add team member": { hi: "टीम सदस्य जोड़ें", gu: "ટીમ સભ્ય ઉમેરો" },
  "Manage branch admins and employees across your agency.": {
    hi: "अपनी एजेंसी की शाखाओं के प्रशासक और कर्मचारी प्रबंधित करें।",
    gu: "તમારી એજન્સીના શાખા સંચાલકો અને કર્મચારીઓ સંચાલિત કરો.",
  },
  "Manage employees in your assigned branch.": {
    hi: "अपनी नियुक्त शाखा के कर्मचारी प्रबंधित करें।",
    gu: "તમારી સોંપેલી શાખાના કર્મચારીઓ સંચાલિત કરો.",
  },
  "Admin not assigned": {
    hi: "प्रशासक नियुक्त नहीं है",
    gu: "સંચાલક નિયુક્ત નથી",
  },
  "Appoint admin": { hi: "प्रशासक नियुक्त करें", gu: "સંચાલક નિયુક્ત કરો" },
  "Advanced access": { hi: "उन्नत पहुँच", gu: "અદ્યતન પ્રવેશ" },
  "Advanced access settings": {
    hi: "उन्नत पहुँच सेटिंग्स",
    gu: "અદ્યતન પ્રવેશ સેટિંગ્સ",
  },
  "Manage custom roles": {
    hi: "कस्टम भूमिकाएँ प्रबंधित करें",
    gu: "કસ્ટમ ભૂમિકાઓ સંચાલિત કરો",
  },
  "Use custom roles only when the standard owner, branch admin, and employee roles do not meet your needs.":
    {
      hi: "कस्टम भूमिकाएँ तभी उपयोग करें जब मालिक, शाखा प्रशासक और कर्मचारी की मानक भूमिकाएँ आपकी ज़रूरत पूरी न करें।",
      gu: "માલિક, શાખા સંચાલક અને કર્મચારીની સામાન્ય ભૂમિકાઓ તમારી જરૂરિયાત પૂરી ન કરે ત્યારે જ કસ્ટમ ભૂમિકાઓ વાપરો.",
    },
  "Only agency owners can manage advanced access.": {
    hi: "केवल एजेंसी मालिक उन्नत पहुँच प्रबंधित कर सकते हैं।",
    gu: "માત્ર એજન્સી માલિકો અદ્યતન પ્રવેશ સંચાલિત કરી શકે છે.",
  },
  "Only agency owners and branch admins can manage employees.": {
    hi: "केवल एजेंसी मालिक और शाखा प्रशासक कर्मचारी प्रबंधित कर सकते हैं।",
    gu: "માત્ર એજન્સી માલિકો અને શાખા સંચાલકો કર્મચારીઓ સંચાલિત કરી શકે છે.",
  },
  "Custom access is managed by the agency owner.": {
    hi: "कस्टम पहुँच एजेंसी मालिक प्रबंधित करता है।",
    gu: "કસ્ટમ પ્રવેશ એજન્સી માલિક સંચાલિત કરે છે.",
  },
  "Manages the agency, all branches, and team access. Operates the main branch by default.":
    {
      hi: "एजेंसी, सभी शाखाएँ और टीम की पहुँच प्रबंधित करता है। डिफ़ॉल्ट रूप से मुख्य शाखा संचालित करता है।",
      gu: "એજન્સી, બધી શાખાઓ અને ટીમનો પ્રવેશ સંચાલિત કરે છે. ડિફોલ્ટ રૂપે મુખ્ય શાખા ચલાવે છે.",
    },
  "Runs this branch and manages its employees. Appointed by the agency owner.":
    {
      hi: "इस शाखा को संचालित करता है और उसके कर्मचारी प्रबंधित करता है। एजेंसी मालिक द्वारा नियुक्त।",
      gu: "આ શાખા ચલાવે છે અને તેના કર્મચારીઓ સંચાલિત કરે છે. એજન્સી માલિક દ્વારા નિયુક્ત.",
    },
  "Works with bookings, customers, finance, trips, and fleet in this branch. Cannot manage staff or agency settings.":
    {
      hi: "इस शाखा की बुकिंग, ग्राहक, वित्त, यात्राएँ और वाहनों का काम करता है। कर्मचारी या एजेंसी सेटिंग्स प्रबंधित नहीं कर सकता।",
      gu: "આ શાખાની બુકિંગ, ગ્રાહકો, નાણાં, મુસાફરી અને વાહનોનું કામ કરે છે. કર્મચારીઓ અથવા એજન્સી સેટિંગ્સ સંચાલિત કરી શકતો નથી.",
    },
  "Branch bookings": { hi: "शाखा बुकिंग", gu: "શાખાની બુકિંગ" },
  "Employee dashboard": { hi: "कर्मचारी डैशबोर्ड", gu: "કર્મચારી ડેશબોર્ડ" },
  "Employee commission": { hi: "कर्मचारी कमीशन", gu: "કર્મચારી કમિશન" },
  "TEAM & OPERATOR BALANCES": {
    hi: "टीम और ऑपरेटर शेष",
    gu: "ટીમ અને ઓપરેટર બેલેન્સ",
  },
  Extra: { hi: "अतिरिक्त", gu: "વધારાનું" },
  "User menu": { hi: "उपयोगकर्ता मेनू", gu: "વપરાશકર્તા મેનુ" },
  Security: { hi: "सुरक्षा", gu: "સુરક્ષા" },
  "UI settings": { hi: "इंटरफ़ेस सेटिंग्स", gu: "ઇન્ટરફેસ સેટિંગ્સ" },
  "Subscription & billing": {
    hi: "सदस्यता और बिलिंग",
    gu: "સબ્સ્ક્રિપ્શન અને બિલિંગ",
  },
  "Manage your profile, security, agency, and workspace preferences.": {
    hi: "अपनी प्रोफ़ाइल, सुरक्षा, एजेंसी और कार्यक्षेत्र की प्राथमिकताएँ प्रबंधित करें।",
    gu: "તમારી પ્રોફાઇલ, સુરક્ષા, એજન્સી અને કાર્યસ્થળની પસંદગીઓ સંચાલિત કરો.",
  },
  "Manage your data and privacy requests.": {
    hi: "अपना डेटा और गोपनीयता अनुरोध प्रबंधित करें।",
    gu: "તમારો ડેટા અને ગોપનીયતા વિનંતીઓ સંચાલિત કરો.",
  },
  "Bulk data is available to agency administrators.": {
    hi: "बल्क डेटा एजेंसी प्रशासकों के लिए उपलब्ध है।",
    gu: "બલ્ક ડેટા એજન્સી સંચાલકો માટે ઉપલબ્ધ છે.",
  },
  "WORKSPACE PREFERENCES": {
    hi: "कार्यक्षेत्र की प्राथमिकताएँ",
    gu: "કાર્યસ્થળની પસંદગીઓ",
  },
  "Make the workspace yours": {
    hi: "कार्यक्षेत्र अपनी पसंद के अनुसार बनाएँ",
    gu: "કાર્યસ્થળને તમારી પસંદ મુજબ બનાવો",
  },
  "Choose your language and display preferences.": {
    hi: "अपनी भाषा और प्रदर्शन की प्राथमिकताएँ चुनें।",
    gu: "તમારી ભાષા અને પ્રદર્શનની પસંદગીઓ પસંદ કરો.",
  },
  "Select the language used across the platform.": {
    hi: "प्लेटफ़ॉर्म में उपयोग होने वाली भाषा चुनें।",
    gu: "પ્લેટફોર્મમાં વપરાતી ભાષા પસંદ કરો.",
  },
  "Display density": { hi: "प्रदर्शन घनत्व", gu: "પ્રદર્શન ઘનતા" },
  "Adjust spacing in your workspace. Saved on this device.": {
    hi: "कार्यक्षेत्र का अंतराल समायोजित करें। इस डिवाइस पर सहेजा जाता है।",
    gu: "કાર્યસ્થળમાં અંતર ગોઠવો. આ ઉપકરણ પર સાચવવામાં આવે છે.",
  },
  Comfortable: { hi: "आरामदायक", gu: "આરામદાયક" },
  Compact: { hi: "सघन", gu: "સંક્ષિપ્ત" },
  "Display preference saved.": {
    hi: "प्रदर्शन की प्राथमिकता सहेजी गई।",
    gu: "પ્રદર્શનની પસંદગી સાચવવામાં આવી.",
  },
  "Preference applied for this session. Browser storage is unavailable.": {
    hi: "इस सत्र में प्राथमिकता लागू हुई। ब्राउज़र संग्रहण उपलब्ध नहीं है।",
    gu: "આ સત્ર માટે પસંદગી લાગુ કરી. બ્રાઉઝર સંગ્રહ ઉપલબ્ધ નથી.",
  },
  Language: { hi: "भाषा", gu: "ભાષા" },
  "Traos by DigolTech home": {
    hi: "Traos by DigolTech होम",
    gu: "Traos by DigolTech હોમ",
  },
  "Main navigation": { hi: "मुख्य नेविगेशन", gu: "મુખ્ય નેવિગેશન" },
  "Account navigation": { hi: "खाता नेविगेशन", gu: "ખાતા નેવિગેશન" },
  "Page navigation": { hi: "पृष्ठ नेविगेशन", gu: "પૃષ્ઠ નેવિગેશન" },
  "Keep your routes, seats, team, and bookings moving together with Traos by DigolTech.":
    {
      hi: "Traos by DigolTech के साथ अपने मार्ग, सीटें, टीम और बुकिंग एक साथ सँभालें।",
      gu: "Traos by DigolTech સાથે તમારા રૂટ, બેઠકો, ટીમ અને બુકિંગને એકસાથે સંચાલિત કરો.",
    },
  Explore: { hi: "देखें", gu: "જુઓ" },
  Information: { hi: "जानकारी", gu: "માહિતી" },
  "Subscribe to newsletter": {
    hi: "न्यूज़लेटर की सदस्यता लें",
    gu: "સમાચારપત્ર માટે નોંધણી કરો",
  },
  "Good news for the road ahead.": {
    hi: "आगे की राह के लिए अच्छी खबरें।",
    gu: "આગળની સફર માટે સારા સમાચાર.",
  },
  "Every trip.": { hi: "हर यात्रा।", gu: "દરેક મુસાફરી." },
  "One clear view.": { hi: "एक स्पष्ट नज़रिया।", gu: "એક સ્પષ્ટ દૃશ્ય." },
  "Less chasing.": { hi: "कम भागदौड़।", gu: "ઓછી દોડધામ." },
  "More moving.": { hi: "ज़्यादा प्रगति।", gu: "વધુ પ્રગતિ." },
  "More clarity for every route, booking, and decision. Built by DigolTech for travel teams on the move.":
    {
      hi: "हर मार्ग, बुकिंग और निर्णय में अधिक स्पष्टता। DigolTech ने यात्रा टीमों के लिए बनाया है।",
      gu: "દરેક રૂટ, બુકિંગ અને નિર્ણયમાં વધુ સ્પષ્ટતા. DigolTech દ્વારા ટ્રાવેલ ટીમો માટે બનાવેલું.",
    },
  "Product updates and useful travel operations ideas. Sent only when you opt in.":
    {
      hi: "उत्पाद की खबरें और यात्रा संचालन के उपयोगी सुझाव। केवल आपकी सहमति पर भेजे जाएँगे।",
      gu: "ઉત્પાદન સમાચાર અને મુસાફરી સંચાલન માટે ઉપયોગી સૂચનો. તમારી સંમતિ હોય ત્યારે જ મોકલાશે.",
    },
  "Your email address": { hi: "आपका ईमेल पता", gu: "તમારું ઈમેઇલ સરનામું" },
  "Check your inbox to confirm your subscription.": {
    hi: "सदस्यता की पुष्टि के लिए अपना इनबॉक्स देखें।",
    gu: "નોંધણીની પુષ્ટિ માટે તમારું ઇનબૉક્સ તપાસો.",
  },
  "We could not send the confirmation. Please try again.": {
    hi: "पुष्टि संदेश नहीं भेजा जा सका। कृपया फिर कोशिश करें।",
    gu: "પુષ્ટિ સંદેશ મોકલી શકાયો નથી. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  "Confirm your email to subscribe. Unsubscribe any time.": {
    hi: "सदस्यता के लिए ईमेल की पुष्टि करें। कभी भी सदस्यता समाप्त कर सकते हैं।",
    gu: "નોંધણી માટે ઈમેઇલની પુષ્ટિ કરો. ગમે ત્યારે નોંધણી રદ કરી શકો છો.",
  },
  "Thoughtfully made for travel teams.": {
    hi: "यात्रा टीमों के लिए सोच समझकर बनाया गया।",
    gu: "ટ્રાવેલ ટીમો માટે વિચારપૂર્વક બનાવેલું.",
  },
  "Confirming your subscription…": {
    hi: "आपकी सदस्यता की पुष्टि हो रही है…",
    gu: "તમારી નોંધણીની પુષ્ટિ થઈ રહી છે…",
  },
  "You’re on the list.": {
    hi: "आप सूची में शामिल हो गए हैं।",
    gu: "તમે યાદીમાં સામેલ થઈ ગયા છો.",
  },
  "This link is unavailable.": {
    hi: "यह लिंक उपलब्ध नहीं है।",
    gu: "આ લિંક ઉપલબ્ધ નથી.",
  },
  "Thanks for joining. Watch your inbox for Traos by DigolTech updates.": {
    hi: "जुड़ने के लिए धन्यवाद। Traos by DigolTech की खबरों के लिए अपना इनबॉक्स देखें।",
    gu: "જોડાવા બદલ આભાર. Traos by DigolTechના સમાચાર માટે તમારું ઇનબૉક્સ તપાસો.",
  },
  "The link may be invalid. You can subscribe again from the home page.": {
    hi: "लिंक अमान्य हो सकता है। आप होम पेज से फिर सदस्यता ले सकते हैं।",
    gu: "લિંક અમાન્ય હોઈ શકે છે. તમે હોમ પેજ પરથી ફરી નોંધણી કરી શકો છો.",
  },
  "One moment while we confirm your email.": {
    hi: "हम आपके ईमेल की पुष्टि कर रहे हैं।",
    gu: "અમે તમારા ઈમેઇલની પુષ્ટિ કરી રહ્યા છીએ.",
  },
  "Updating your preference…": {
    hi: "आपकी पसंद अपडेट हो रही है…",
    gu: "તમારી પસંદગી અપડેટ થઈ રહી છે…",
  },
  "You’ve been unsubscribed.": {
    hi: "आपकी सदस्यता समाप्त कर दी गई है।",
    gu: "તમારી નોંધણી રદ કરવામાં આવી છે.",
  },
  "You won’t receive newsletter updates from us.": {
    hi: "अब आपको हमारे न्यूज़लेटर नहीं मिलेंगे।",
    gu: "હવે તમને અમારા સમાચારપત્ર નહીં મળે.",
  },
  "Please use the unsubscribe link in your latest email.": {
    hi: "कृपया अपने नवीनतम ईमेल का सदस्यता समाप्ति लिंक उपयोग करें।",
    gu: "કૃપા કરીને તમારા તાજેતરના ઈમેઇલમાં આપેલી નોંધણી રદ કરવાની લિંક વાપરો.",
  },
  "One moment, please.": {
    hi: "कृपया एक क्षण रुकें।",
    gu: "કૃપા કરીને એક ક્ષણ રાહ જુઓ.",
  },
  "Bookings that stay in sync": {
    hi: "हमेशा तालमेल में रहने वाली बुकिंग",
    gu: "હંમેશા સુમેળમાં રહેતા બુકિંગ",
  },
  "Finance with a clear trail": {
    hi: "स्पष्ट हिसाब वाला वित्त प्रबंधन",
    gu: "સ્પષ્ટ હિસાબ સાથેનું નાણાં સંચાલન",
  },
  "The right view for every team": {
    hi: "हर टीम के लिए सही जानकारी",
    gu: "દરેક ટીમ માટે યોગ્ય માહિતી",
  },
  "Set up your network": {
    hi: "अपना नेटवर्क स्थापित करें",
    gu: "તમારું નેટવર્ક ગોઠવો",
  },
  "Bring branches, people, fleet, and routes into one place.": {
    hi: "शाखाओं, लोगों, वाहनों और मार्गों को एक जगह लाएँ।",
    gu: "શાખાઓ, લોકો, વાહનો અને રૂટને એક જગ્યાએ લાવો.",
  },
  "Plan the next departure": {
    hi: "अगली यात्रा की योजना बनाएँ",
    gu: "આગામી પ્રસ્થાનની યોજના બનાવો",
  },
  "Schedule trips, set fares, and make seats ready to sell.": {
    hi: "यात्राएँ तय करें, किराया निर्धारित करें और सीटें बिक्री के लिए तैयार करें।",
    gu: "મુસાફરી નક્કી કરો, ભાડાં ગોઠવો અને બેઠકો વેચાણ માટે તૈયાર કરો.",
  },
  "Keep the whole journey moving": {
    hi: "पूरी यात्रा को सुचारु रखें",
    gu: "સમગ્ર સફરને સરળતાથી આગળ વધારો",
  },
  "Manage bookings, payments, cancellations, and reports together.": {
    hi: "बुकिंग, भुगतान, रद्दीकरण और रिपोर्ट एक साथ सँभालें।",
    gu: "બુકિંગ, ચુકવણી, રદબાતલ અને અહેવાલ એક સાથે સંચાલિત કરો.",
  },
  Platform: { hi: "प्लेटफ़ॉर्म", gu: "પ્લેટફોર્મ" },
  Contact: { hi: "संपर्क", gu: "સંપર્ક" },
  "Get started": { hi: "शुरू करें", gu: "શરૂ કરો" },
  "Sign in": { hi: "साइन इन करें", gu: "સાઇન ઇન કરો" },
  "Sign out": { hi: "साइन आउट करें", gu: "સાઇન આઉટ કરો" },
  "Log out": { hi: "लॉग आउट करें", gu: "લૉગ આઉટ કરો" },
  "Create your account": { hi: "अपना खाता बनाएँ", gu: "તમારું ખાતું બનાવો" },
  "Create an account": { hi: "खाता बनाएँ", gu: "ખાતું બનાવો" },
  "I already have an account": {
    hi: "मेरे पास पहले से खाता है",
    gu: "મારું ખાતું પહેલેથી છે",
  },
  "How it works": { hi: "यह कैसे काम करता है", gu: "તે કેવી રીતે કામ કરે છે" },
  Finance: { hi: "वित्त", gu: "નાણાં" },
  Dashboard: { hi: "डैशबोर्ड", gu: "ડૅશબોર્ડ" },
  "Agency dashboard": { hi: "एजेंसी डैशबोर्ड", gu: "એજન્સી ડૅશબોર્ડ" },
  "Branch dashboard": { hi: "शाखा डैशबोर्ड", gu: "શાખા ડૅશબોર્ડ" },
  "A live overview of your agency operations.": {
    hi: "आपकी एजेंसी के संचालन की ताज़ा जानकारी।",
    gu: "તમારી એજન્સીની કામગીરીની તાજી માહિતી.",
  },
  "A live overview of your branch operations.": {
    hi: "आपकी शाखा के संचालन की ताज़ा जानकारी।",
    gu: "તમારી શાખાની કામગીરીની તાજી માહિતી.",
  },
  "Bookings today": { hi: "आज की बुकिंग", gu: "આજનાં બુકિંગ" },
  "Sales today": { hi: "आज की बिक्री", gu: "આજનું વેચાણ" },
  "Upcoming trips": { hi: "आगामी यात्राएँ", gu: "આગામી મુસાફરીઓ" },
  "Confirmed bookings": { hi: "पुष्ट बुकिंग", gu: "પુષ્ટિ થયેલા બુકિંગ" },
  "Confirmed booking value": {
    hi: "पुष्ट बुकिंग का मूल्य",
    gu: "પુષ્ટિ થયેલા બુકિંગનું મૂલ્ય",
  },
  "Scheduled departures": {
    hi: "निर्धारित प्रस्थान",
    gu: "નિર્ધારિત પ્રસ્થાન",
  },
  Bookings: { hi: "बुकिंग", gu: "બુકિંગ" },
  Trips: { hi: "यात्राएँ", gu: "મુસાફરીઓ" },
  "seats left": { hi: "सीटें बची हैं", gu: "બેઠકો બાકી છે" },
  "bus photo": { hi: "बस की फ़ोटो", gu: "બસનો ફોટો" },
  "bus photos": { hi: "बस की फ़ोटो", gu: "બસના ફોટા" },
  Buses: { hi: "बसें", gu: "બસો" },
  "Routes & Stops": { hi: "मार्ग और स्टॉप", gu: "રૂટ અને સ્ટોપ" },
  Routes: { hi: "मार्ग", gu: "રૂટ" },
  Operators: { hi: "ऑपरेटर", gu: "ઓપરેટરો" },
  Branches: { hi: "शाखाएँ", gu: "શાખાઓ" },
  Agents: { hi: "एजेंट", gu: "એજન્ટો" },
  Drivers: { hi: "ड्राइवर", gu: "ડ્રાઇવરો" },
  "Roles & permissions": {
    hi: "भूमिकाएँ और अनुमतियाँ",
    gu: "ભૂમિકાઓ અને પરવાનગીઓ",
  },
  "Agency activity": { hi: "एजेंसी गतिविधि", gu: "એજન્સીની પ્રવૃત્તિ" },
  "Bulk data": { hi: "बल्क डेटा", gu: "બલ્ક ડેટા" },
  "Privacy requests": { hi: "गोपनीयता अनुरोध", gu: "ગોપનીયતા વિનંતીઓ" },
  Notifications: { hi: "सूचनाएँ", gu: "સૂચનાઓ" },
  Settings: { hi: "सेटिंग्स", gu: "સેટિંગ્સ" },
  "My profile": { hi: "मेरी प्रोफ़ाइल", gu: "મારી પ્રોફાઇલ" },
  "Profile & settings": {
    hi: "प्रोफ़ाइल और सेटिंग्स",
    gu: "પ્રોફાઇલ અને સેટિંગ્સ",
  },
  Home: { hi: "होम", gu: "હોમ" },
  Search: { hi: "खोजें", gu: "શોધો" },
  Cancel: { hi: "रद्द करें", gu: "રદ કરો" },
  Save: { hi: "सहेजें", gu: "સાચવો" },
  Delete: { hi: "हटाएँ", gu: "કાઢી નાખો" },
  Edit: { hi: "संपादित करें", gu: "ફેરફાર કરો" },
  Add: { hi: "जोड़ें", gu: "ઉમેરો" },
  Close: { hi: "बंद करें", gu: "બંધ કરો" },
  Back: { hi: "वापस", gu: "પાછા" },
  Next: { hi: "अगला", gu: "આગળ" },
  Continue: { hi: "जारी रखें", gu: "ચાલુ રાખો" },
  Submit: { hi: "जमा करें", gu: "સબમિટ કરો" },
  "Loading...": { hi: "लोड हो रहा है...", gu: "લોડ થઈ રહ્યું છે..." },
  "No results found": {
    hi: "कोई परिणाम नहीं मिला",
    gu: "કોઈ પરિણામ મળ્યું નથી",
  },
  Email: { hi: "ईमेल", gu: "ઈમેઇલ" },
  "Email address": { hi: "ईमेल पता", gu: "ઈમેઇલ સરનામું" },
  Password: { hi: "पासवर्ड", gu: "પાસવર્ડ" },
  "Confirm password": {
    hi: "पासवर्ड की पुष्टि करें",
    gu: "પાસવર્ડની પુષ્ટિ કરો",
  },
  "Your password": { hi: "आपका पासवर्ड", gu: "તમારો પાસવર્ડ" },
  "Show password": { hi: "पासवर्ड दिखाएँ", gu: "પાસવર્ડ બતાવો" },
  "Hide password": { hi: "पासवर्ड छिपाएँ", gu: "પાસવર્ડ છુપાવો" },
  "Enter a valid email address": {
    hi: "सही ईमेल पता दर्ज करें",
    gu: "માન્ય ઈમેઇલ સરનામું દાખલ કરો",
  },
  "Password must be at least 8 characters": {
    hi: "पासवर्ड कम से कम 8 अक्षरों का होना चाहिए",
    gu: "પાસવર્ડ ઓછામાં ઓછો 8 અક્ષરનો હોવો જોઈએ",
  },
  "Passwords do not match": {
    hi: "पासवर्ड मेल नहीं खाते",
    gu: "પાસવર્ડ મેળ ખાતા નથી",
  },
  "Check your details": { hi: "अपनी जानकारी जाँचें", gu: "તમારી માહિતી તપાસો" },
  "Unable to sign in": {
    hi: "साइन इन नहीं हो सका",
    gu: "સાઇન ઇન થઈ શક્યું નથી",
  },
  "Unable to create account": {
    hi: "खाता नहीं बनाया जा सका",
    gu: "ખાતું બનાવી શકાયું નથી",
  },
  "Signing in…": { hi: "साइन इन हो रहा है…", gu: "સાઇન ઇન થઈ રહ્યું છે…" },
  "Creating account…": {
    hi: "खाता बनाया जा रहा है…",
    gu: "ખાતું બનાવાઈ રહ્યું છે…",
  },
  "First name": { hi: "पहला नाम", gu: "પ્રથમ નામ" },
  "Last name": { hi: "उपनाम", gu: "અટક" },
  Phone: { hi: "फ़ोन", gu: "ફોન" },
  Name: { hi: "नाम", gu: "નામ" },
  Status: { hi: "स्थिति", gu: "સ્થિતિ" },
  Date: { hi: "तारीख", gu: "તારીખ" },
  Amount: { hi: "राशि", gu: "રકમ" },
  Actions: { hi: "कार्रवाइयाँ", gu: "ક્રિયાઓ" },
  ACTIVE: { hi: "सक्रिय", gu: "સક્રિય" },
  INACTIVE: { hi: "निष्क्रिय", gu: "નિષ્ક્રિય" },
  SCHEDULED: { hi: "निर्धारित", gu: "નિર્ધારિત" },
  CANCELLED: { hi: "रद्द", gu: "રદ" },
  CONFIRMED: { hi: "पुष्ट", gu: "પુષ્ટિ થયેલું" },
  COMPLETED: { hi: "पूरा हुआ", gu: "પૂર્ણ થયેલું" },
  PENDING: { hi: "लंबित", gu: "બાકી" },
  TRIAL: { hi: "परीक्षण अवधि", gu: "ટ્રાયલ અવધિ" },
  OPEN: { hi: "खुला", gu: "ખુલ્લું" },
  PAID: { hi: "भुगतान किया गया", gu: "ચૂકવાયેલું" },
  EXPIRED: { hi: "समाप्त", gu: "સમાપ્ત" },
  SENT: { hi: "भेजा गया", gu: "મોકલાયેલું" },
  FAILED: { hi: "विफल", gu: "નિષ્ફળ" },
  IN_APP: { hi: "ऐप में", gu: "ઍપમાં" },
  Read: { hi: "पढ़ा गया", gu: "વાંચેલું" },
  Unread: { hi: "अपठित", gu: "ન વાંચેલું" },
  "Privacy Policy": { hi: "गोपनीयता नीति", gu: "ગોપનીયતા નીતિ" },
  "Terms & Conditions": { hi: "नियम और शर्तें", gu: "નિયમો અને શરતો" },
  Terms: { hi: "शर्तें", gu: "શરતો" },
  "Contact us": { hi: "हमसे संपर्क करें", gu: "અમારો સંપર્ક કરો" },
  "Data request": { hi: "डेटा अनुरोध", gu: "ડેટા વિનંતી" },
  "Need help?": { hi: "मदद चाहिए?", gu: "મદદ જોઈએ છે?" },
  "Forgot password?": { hi: "पासवर्ड भूल गए?", gu: "પાસવર્ડ ભૂલી ગયા?" },
  "WELCOME BACK": { hi: "वापसी पर स्वागत है", gu: "પાછા આવવા બદલ સ્વાગત છે" },
  "Sign in to Traos by DigolTech": {
    hi: "Traos by DigolTech में साइन इन करें",
    gu: "Traos by DigolTechમાં સાઇન ઇન કરો",
  },
  "Pick up where your team left off.": {
    hi: "अपनी टीम का काम वहीं से आगे बढ़ाएँ।",
    gu: "તમારી ટીમે જ્યાંથી છોડ્યું હતું ત્યાંથી આગળ વધો.",
  },
  "New to Digol?": { hi: "Digol पर नए हैं?", gu: "Digol પર નવા છો?" },
  "Secure account access": {
    hi: "सुरक्षित खाता पहुँच",
    gu: "સુરક્ષિત ખાતા ઍક્સેસ",
  },
  "A smoother way to move": {
    hi: "यात्रा का एक आसान तरीका",
    gu: "મુસાફરીની વધુ સરળ રીત",
  },
  "Every journey starts with a better plan.": {
    hi: "हर यात्रा की शुरुआत बेहतर योजना से होती है।",
    gu: "દરેક સફર વધુ સારી યોજના સાથે શરૂ થાય છે.",
  },
  "Built for travel teams": {
    hi: "यात्रा टीमों के लिए बनाया गया",
    gu: "ટ્રાવેલ ટીમો માટે બનાવેલું",
  },
  "From the first booking to the final stop": {
    hi: "पहली बुकिंग से आखिरी स्टॉप तक",
    gu: "પહેલા બુકિંગથી અંતિમ સ્ટોપ સુધી",
  },
  "The road ahead, made simpler.": {
    hi: "आगे का सफ़र, अब आसान।",
    gu: "આગળનો રસ્તો, હવે સરળ.",
  },
  "Account access": { hi: "खाता पहुँच", gu: "ખાતા ઍક્સેસ" },
  "Legal and support": {
    hi: "कानूनी जानकारी और सहायता",
    gu: "કાનૂની માહિતી અને સહાય",
  },
  "Request failed": {
    hi: "अनुरोध पूरा नहीं हो सका।",
    gu: "વિનંતી પૂર્ણ થઈ શકી નથી.",
  },
  "Something went wrong. Please try again.": {
    hi: "कुछ गलत हुआ। कृपया फिर कोशिश करें।",
    gu: "કંઈક ખોટું થયું. કૃપા કરીને ફરી પ્રયાસ કરો.",
  },
  "A fresh confirmation link is on its way. Check your inbox and spam folder.":
    {
      hi: "नया पुष्टि लिंक भेजा जा रहा है। अपना इनबॉक्स और स्पैम फ़ोल्डर देखें।",
      gu: "નવી પુષ્ટિ લિંક મોકલાઈ રહી છે. તમારું ઇનબૉક્સ અને સ્પામ ફોલ્ડર તપાસો.",
    },
  "Please sign in and try again.": {
    hi: "कृपया साइन इन करके फिर कोशिश करें।",
    gu: "કૃપા કરીને સાઇન ઇન કરીને ફરી પ્રયાસ કરો.",
  },
  "If an account exists for this email, a reset code has been sent.": {
    hi: "यदि इस ईमेल का खाता है, तो रीसेट कोड भेज दिया गया है।",
    gu: "જો આ ઈમેઇલનું ખાતું હશે તો રીસેટ કોડ મોકલવામાં આવ્યો છે.",
  },
  "If an account exists for this email, a new reset code has been sent.": {
    hi: "यदि इस ईमेल का खाता है, तो नया रीसेट कोड भेज दिया गया है।",
    gu: "જો આ ઈમેઇલનું ખાતું હશે તો નવો રીસેટ કોડ મોકલવામાં આવ્યો છે.",
  },
  "Personal details saved.": {
    hi: "व्यक्तिगत जानकारी सहेजी गई।",
    gu: "વ્યક્તિગત માહિતી સાચવાઈ ગઈ.",
  },
  "Agency details saved.": {
    hi: "एजेंसी की जानकारी सहेजी गई।",
    gu: "એજન્સીની માહિતી સાચવાઈ ગઈ.",
  },
  "Check your new email for a confirmation link. Your current address stays active until you confirm.":
    {
      hi: "पुष्टि लिंक के लिए अपना नया ईमेल देखें। पुष्टि होने तक मौजूदा पता सक्रिय रहेगा।",
      gu: "પુષ્ટિ લિંક માટે તમારું નવું ઈમેઇલ તપાસો. પુષ્ટિ ન કરો ત્યાં સુધી હાલનું સરનામું સક્રિય રહેશે.",
    },
  "Your request has been received. Our team will verify your identity before releasing or changing any data.":
    {
      hi: "आपका अनुरोध मिल गया है। डेटा देने या बदलने से पहले हमारी टीम आपकी पहचान सत्यापित करेगी।",
      gu: "તમારી વિનંતી મળી ગઈ છે. ડેટા આપતા અથવા બદલતા પહેલાં અમારી ટીમ તમારી ઓળખ ચકાસશે.",
    },
  "Request submitted.": {
    hi: "अनुरोध जमा किया गया।",
    gu: "વિનંતી સબમિટ થઈ ગઈ.",
  },
  "Review saved.": { hi: "समीक्षा सहेजी गई।", gu: "સમીક્ષા સાચવાઈ ગઈ." },
  "Enter a review note of at least 10 characters.": {
    hi: "कम से कम 10 अक्षरों की समीक्षा टिप्पणी दर्ज करें।",
    gu: "ઓછામાં ઓછા 10 અક્ષરની સમીક્ષા નોંધ દાખલ કરો.",
  },
  "Role permissions updated. Assigned members now use these permissions.": {
    hi: "भूमिका अनुमतियाँ अपडेट की गईं। संबंधित सदस्य अब इन्हीं अनुमतियों का उपयोग करेंगे।",
    gu: "ભૂમિકાની પરવાનગીઓ અપડેટ થઈ. સંબંધિત સભ્યો હવે આ પરવાનગીઓ વાપરશે.",
  },
  "Custom role created. You can assign it to a team member below.": {
    hi: "कस्टम भूमिका बनाई गई। आप इसे नीचे किसी टीम सदस्य को दे सकते हैं।",
    gu: "કસ્ટમ ભૂમિકા બનાવાઈ. તમે નીચે ટીમના સભ્યને સોંપી શકો છો.",
  },
  "Role deleted.": { hi: "भूमिका हटा दी गई।", gu: "ભૂમિકા કાઢી નાખવામાં આવી." },
  "Delivery preferences saved.": {
    hi: "डिलीवरी की पसंद सहेजी गई।",
    gu: "ડિલિવરી પસંદગીઓ સાચવાઈ ગઈ.",
  },
  "Payment recorded successfully": {
    hi: "भुगतान दर्ज हो गया",
    gu: "ચુકવણી નોંધાઈ ગઈ",
  },
  "Booking cancelled and seats released": {
    hi: "बुकिंग रद्द हुई और सीटें खाली कर दी गईं",
    gu: "બુકિંગ રદ થયું અને બેઠકો ખાલી થઈ ગઈ",
  },
  "Refund recorded successfully": {
    hi: "रिफ़ंड दर्ज हो गया",
    gu: "રિફંડ નોંધાઈ ગયું",
  },
  "Settlement posted successfully": {
    hi: "निपटान दर्ज हो गया",
    gu: "સેટલમેન્ટ નોંધાઈ ગયું",
  },
  "Finance policy saved": {
    hi: "वित्त नीति सहेजी गई",
    gu: "નાણાં નીતિ સાચવાઈ ગઈ",
  },
  "trips created": { hi: "यात्राएँ बनाई गईं", gu: "મુસાફરીઓ બનાવાઈ" },
  skipped: { hi: "छोड़ी गईं", gu: "છોડી દેવાઈ" },
  "Cancellation request for": { hi: "रद्दीकरण अनुरोध", gu: "રદ કરવાની વિનંતી" },
  "sent for agency review.": {
    hi: "एजेंसी की समीक्षा के लिए भेजा गया।",
    gu: "એજન્સીની સમીક્ષા માટે મોકલાઈ.",
  },
  "Custom permissions saved for": {
    hi: "कस्टम अनुमतियाँ सहेजी गईं:",
    gu: "કસ્ટમ પરવાનગીઓ સાચવાઈ:",
  },
  "role was updated.": { hi: "भूमिका अपडेट की गई।", gu: "ભૂમિકા અપડેટ થઈ." },
  "You do not have permission to do this.": {
    hi: "आपको यह करने की अनुमति नहीं है।",
    gu: "તમને આ કરવાની પરવાનગી નથી.",
  },
  "The requested item could not be found.": {
    hi: "माँगी गई वस्तु नहीं मिली।",
    gu: "વિનંતી કરેલી વસ્તુ મળી નથી.",
  },
  "Please check the information and try again.": {
    hi: "जानकारी जाँचें और फिर कोशिश करें।",
    gu: "માહિતી તપાસો અને ફરી પ્રયાસ કરો.",
  },
  "This action conflicts with an existing record.": {
    hi: "यह कार्रवाई मौजूदा रिकॉर्ड से टकराती है।",
    gu: "આ ક્રિયા હાલના રેકોર્ડ સાથે વિરોધાભાસ ધરાવે છે.",
  },
  "Your session has expired. Please sign in again.": {
    hi: "आपका सत्र समाप्त हो गया है। कृपया फिर साइन इन करें।",
    gu: "તમારું સત્ર સમાપ્ત થયું છે. કૃપા કરીને ફરી સાઇન ઇન કરો.",
  },
  "Too many attempts. Please try again later.": {
    hi: "बहुत अधिक प्रयास हुए। कृपया बाद में फिर कोशिश करें।",
    gu: "ઘણા પ્રયત્નો થયા. કૃપા કરીને પછીથી ફરી પ્રયાસ કરો.",
  },
  "One clear platform for travel teams to manage routes, trips, bookings, payments, cancellations, and reports.":
    {
      hi: "यात्रा टीमों के लिए मार्ग, यात्राएँ, बुकिंग, भुगतान, रद्दीकरण और रिपोर्ट सँभालने का एक मंच।",
      gu: "ટ્રાવેલ ટીમો માટે રૂટ, મુસાફરી, બુકિંગ, ચુકવણી, રદબાતલ અને અહેવાલ સંચાલિત કરવાનું એક મંચ.",
    },
  "New ticket booking": { hi: "नई टिकट बुकिंग", gu: "નવી ટિકિટ બુકિંગ" },
  "BOOKING DESK": { hi: "बुकिंग डेस्क", gu: "બુકિંગ ડેસ્ક" },
  "Book a bus ticket": { hi: "बस टिकट बुक करें", gu: "બસ ટિકિટ બુક કરો" },
  "Choose your journey, reserve seats and issue a ticket.": {
    hi: "अपनी यात्रा चुनें, सीटें आरक्षित करें और टिकट जारी करें।",
    gu: "તમારી મુસાફરી પસંદ કરો, બેઠકો અનામત રાખો અને ટિકિટ આપો.",
  },
  "Booking steps": { hi: "बुकिंग के चरण", gu: "બુકિંગનાં પગલાં" },
  "Bus & timing": { hi: "बस और समय", gu: "બસ અને સમય" },
  Passengers: { hi: "यात्री", gu: "મુસાફરો" },
  Payment: { hi: "भुगतान", gu: "ચુકવણી" },
  "Change seats": { hi: "सीटें बदलें", gu: "બેઠકો બદલો" },
  "Enter valid required details for every passenger.": {
    hi: "हर यात्री की आवश्यक जानकारी सही भरें।",
    gu: "દરેક મુસાફરની જરૂરી વિગતો યોગ્ય રીતે ભરો.",
  },
  "Passenger details must match the selected seat eligibility.": {
    hi: "यात्री की जानकारी चयनित सीट की पात्रता से मेल खानी चाहिए।",
    gu: "મુસાફરની વિગતો પસંદ કરેલી બેઠકની પાત્રતા સાથે મેળ ખાતી હોવી જોઈએ.",
  },
  "Continue to payment": { hi: "भुगतान पर जाएँ", gu: "ચુકવણી માટે આગળ વધો" },
  "Review & payment": { hi: "समीक्षा और भुगतान", gu: "સમીક્ષા અને ચુકવણી" },
  "Payment entry": { hi: "भुगतान दर्ज करें", gu: "ચુકવણી નોંધો" },
  "Record money already received, or leave payment pending.": {
    hi: "प्राप्त राशि दर्ज करें या भुगतान लंबित रखें।",
    gu: "મળેલી રકમ નોંધો અથવા ચુકવણી બાકી રાખો.",
  },
  "Payment status": { hi: "भुगतान की स्थिति", gu: "ચુકવણીની સ્થિતિ" },
  "Payment pending": { hi: "भुगतान लंबित", gu: "ચુકવણી બાકી" },
  "Full payment received": {
    hi: "पूरा भुगतान प्राप्त",
    gu: "સંપૂર્ણ ચુકવણી મળી",
  },
  "Partial payment received": {
    hi: "आंशिक भुगतान प्राप्त",
    gu: "આંશિક ચુકવણી મળી",
  },
  "Amount received": { hi: "प्राप्त राशि", gu: "મળેલી રકમ" },
  "Full payment includes the final tax calculated by the agency. No online charge is made.":
    {
      hi: "पूरे भुगतान में एजेंसी द्वारा गणना किया गया कर शामिल है। कोई ऑनलाइन शुल्क नहीं लिया जाता।",
      gu: "સંપૂર્ણ ચુકવણીમાં એજન્સી દ્વારા ગણવામાં આવેલ કર સામેલ છે. ઑનલાઇન રકમ લેવામાં આવતી નથી.",
    },
  "No buses found. Try another journey or travel date.": {
    hi: "कोई बस नहीं मिली। दूसरी यात्रा या तारीख चुनें।",
    gu: "કોઈ બસ મળી નથી. બીજી મુસાફરી કે તારીખ પસંદ કરો.",
  },
  "Search with a PNR, passenger email or phone number.": {
    hi: "PNR, यात्री ईमेल या फोन नंबर से खोजें।",
    gu: "PNR, મુસાફરના ઇમેઇલ કે ફોન નંબરથી શોધો.",
  },
  "PNR, email or phone number": {
    hi: "PNR, ईमेल या फोन नंबर",
    gu: "PNR, ઇમેઇલ કે ફોન નંબર",
  },
  "Enter PNR, email or phone number": {
    hi: "PNR, ईमेल या फोन नंबर दर्ज करें",
    gu: "PNR, ઇમેઇલ કે ફોન નંબર લખો",
  },
  "Enter any of these details to find matching passenger tickets.": {
    hi: "यात्री टिकट खोजने के लिए इनमें से कोई जानकारी दर्ज करें।",
    gu: "મુસાફરની ટિકિટ શોધવા આમાંથી કોઈ વિગત લખો.",
  },
  "matching tickets": { hi: "मिलते टिकट", gu: "મેળ ખાતી ટિકિટો" },
  "View all results": { hi: "सभी परिणाम देखें", gu: "બધા પરિણામો જુઓ" },
  "No tickets found for this search.": {
    hi: "इस खोज के लिए कोई टिकट नहीं मिला।",
    gu: "આ શોધ માટે કોઈ ટિકિટ મળી નથી.",
  },
  "Unable to find tickets": {
    hi: "टिकट नहीं खोज सके",
    gu: "ટિકિટ શોધી શકાઈ નથી",
  },
  "Search PNR, email or phone number": {
    hi: "PNR, ईमेल या फोन नंबर खोजें",
    gu: "PNR, ઇમેઇલ કે ફોન નંબર શોધો",
  },
  "Related buses": { hi: "संबंधित बसें", gu: "સંબંધિત બસો" },
  "Open a vehicle to review its details, facilities and journeys.": {
    hi: "वाहन की जानकारी, सुविधाएँ और यात्राएँ देखने के लिए खोलें।",
    gu: "વાહનની વિગતો, સુવિધાઓ અને મુસાફરી જોવા તેને ખોલો.",
  },
  "Bus profile": { hi: "बस प्रोफ़ाइल", gu: "બસ પ્રોફાઇલ" },
  "Bus details": { hi: "बस की जानकारी", gu: "બસની વિગતો" },
  "Vehicle information, facilities and related journeys.": {
    hi: "वाहन की जानकारी, सुविधाएँ और संबंधित यात्राएँ।",
    gu: "વાહનની વિગતો, સુવિધાઓ અને સંબંધિત મુસાફરી.",
  },
  "Vehicle details": { hi: "वाहन की जानकारी", gu: "વાહનની વિગતો" },
  "Facilities & photos": { hi: "सुविधाएँ और फोटो", gu: "સુવિધાઓ અને ફોટા" },
  "No facilities added.": {
    hi: "कोई सुविधा नहीं जोड़ी गई।",
    gu: "કોઈ સુવિધાઓ ઉમેરેલી નથી.",
  },
  "Related journeys": { hi: "संबंधित यात्राएँ", gu: "સંબંધિત મુસાફરી" },
  "Recent journeys assigned to this vehicle.": {
    hi: "इस वाहन को सौंपी गई हाल की यात्राएँ।",
    gu: "આ વાહનને સોંપાયેલી તાજેતરની મુસાફરી.",
  },
  "Deactivate bus?": { hi: "बस निष्क्रिय करें?", gu: "બસ નિષ્ક્રિય કરવી?" },
  "Add custom role": { hi: "कस्टम भूमिका जोड़ें", gu: "કસ્ટમ ભૂમિકા ઉમેરો" },
  "Start from an existing role": {
    hi: "मौजूदा भूमिका से शुरू करें",
    gu: "હાલની ભૂમિકાથી શરૂ કરો",
  },
  "Build from scratch": { hi: "नई भूमिका बनाएँ", gu: "નવી ભૂમિકા બનાવો" },
  "Search permissions": { hi: "अनुमतियाँ खोजें", gu: "પરવાનગીઓ શોધો" },
  "Search by action or feature": {
    hi: "कार्य या सुविधा से खोजें",
    gu: "ક્રિયા કે સુવિધાથી શોધો",
  },
  "permissions selected": { hi: "अनुमतियाँ चयनित", gu: "પરવાનગીઓ પસંદ કરેલી" },
  "No permissions match your search.": {
    hi: "इस खोज से कोई अनुमति नहीं मिली।",
    gu: "આ શોધ સાથે કોઈ પરવાનગી મળતી નથી.",
  },
  selected: { hi: "चयनित", gu: "પસંદ કરેલી" },
  "Select group": { hi: "समूह चुनें", gu: "જૂથ પસંદ કરો" },
  "Clear group": { hi: "समूह हटाएँ", gu: "જૂથની પસંદગી દૂર કરો" },
  "User profile": { hi: "उपयोगकर्ता प्रोफ़ाइल", gu: "વપરાશકર્તા પ્રોફાઇલ" },
  "User profile sections": { hi: "प्रोफ़ाइल अनुभाग", gu: "પ્રોફાઇલ વિભાગો" },
  "Personal information, organization details, access and documents.": {
    hi: "व्यक्तिगत जानकारी, संस्था का विवरण, पहुँच और दस्तावेज़।",
    gu: "વ્યક્તિગત માહિતી, સંસ્થાની વિગતો, ઍક્સેસ અને દસ્તાવેજો.",
  },
  "Edit personal information": {
    hi: "व्यक्तिगत जानकारी संपादित करें",
    gu: "વ્યક્તિગત માહિતી સંપાદિત કરો",
  },
  "Keep contact, address and emergency details up to date.": {
    hi: "संपर्क, पता और आपातकालीन विवरण अद्यतित रखें।",
    gu: "સંપર્ક, સરનામું અને કટોકટીની વિગતો અપડેટ રાખો.",
  },
  "Personal information saved.": {
    hi: "व्यक्तिगत जानकारी सहेजी गई।",
    gu: "વ્યક્તિગત માહિતી સાચવવામાં આવી.",
  },
  "Date of birth": { hi: "जन्म तिथि", gu: "જન્મ તારીખ" },
  "Job title": { hi: "पद", gu: "પદ" },
  "Emergency contact name": {
    hi: "आपातकालीन संपर्क का नाम",
    gu: "કટોકટીના સંપર્કનું નામ",
  },
  "Emergency contact phone": {
    hi: "आपातकालीन संपर्क फोन",
    gu: "કટોકટીના સંપર્કનો ફોન",
  },
  "Prefer not to say": { hi: "बताना नहीं चाहते", gu: "જણાવવા માંગતા નથી" },
  "Role & permissions": {
    hi: "भूमिका और अनुमतियाँ",
    gu: "ભૂમિકા અને પરવાનગીઓ",
  },
  "Contact and identity details for this team member.": {
    hi: "इस टीम सदस्य के संपर्क और पहचान का विवरण।",
    gu: "આ ટીમ સભ્યની સંપર્ક અને ઓળખની વિગતો.",
  },
  "Agency information": { hi: "एजेंसी की जानकारी", gu: "એજન્સીની માહિતી" },
  "Branch information": { hi: "शाखा की जानकारी", gu: "શાખાની માહિતી" },
  "Account information": { hi: "खाते की जानकारी", gu: "ખાતાની માહિતી" },
  "Email verified": { hi: "ईमेल सत्यापित", gu: "ઇમેઇલ ચકાસેલું" },
  "Onboarding completed": {
    hi: "शुरुआती सेटअप पूरा",
    gu: "પ્રારંભિક સેટઅપ પૂર્ણ",
  },
  "Role type": { hi: "भूमिका का प्रकार", gu: "ભૂમિકાનો પ્રકાર" },
  "Standard role": { hi: "मानक भूमिका", gu: "પ્રમાણભૂત ભૂમિકા" },
  "Custom role": { hi: "कस्टम भूमिका", gu: "કસ્ટમ ભૂમિકા" },
  "View role": { hi: "भूमिका देखें", gu: "ભૂમિકા જુઓ" },
  "Change role & permissions": {
    hi: "भूमिका और अनुमतियाँ बदलें",
    gu: "ભૂમિકા અને પરવાનગીઓ બદલો",
  },
  Documents: { hi: "दस्तावेज़", gu: "દસ્તાવેજો" },
  "Document images are visible only to authorized team managers.": {
    hi: "दस्तावेज़ की छवियाँ केवल अधिकृत टीम प्रबंधकों को दिखाई देती हैं।",
    gu: "દસ્તાવેજોની છબીઓ માત્ર અધિકૃત ટીમ સંચાલકો જોઈ શકે છે.",
  },
  "No documents uploaded": {
    hi: "कोई दस्तावेज़ अपलोड नहीं हुआ",
    gu: "કોઈ દસ્તાવેજ અપલોડ થયો નથી",
  },
  "Add identity, address or employment document images.": {
    hi: "पहचान, पते या रोजगार के दस्तावेज़ की छवियाँ जोड़ें।",
    gu: "ઓળખ, સરનામું અથવા રોજગારના દસ્તાવેજોની છબીઓ ઉમેરો.",
  },
  "Add document image": {
    hi: "दस्तावेज़ की छवि जोड़ें",
    gu: "દસ્તાવેજની છબી ઉમેરો",
  },
  "PNG, JPEG or WebP · Up to 1 MB per image · Maximum 10 documents.": {
    hi: "PNG, JPEG या WebP · हर छवि अधिकतम 1 MB · अधिकतम 10 दस्तावेज़।",
    gu: "PNG, JPEG અથવા WebP · દરેક છબી વધુમાં વધુ 1 MB · વધુમાં વધુ 10 દસ્તાવેજો.",
  },
  "Document title": { hi: "दस्तावेज़ का शीर्षक", gu: "દસ્તાવેજનું શીર્ષક" },
  "Choose document image": {
    hi: "दस्तावेज़ की छवि चुनें",
    gu: "દસ્તાવેજની છબી પસંદ કરો",
  },
  "Upload document": { hi: "दस्तावेज़ अपलोड करें", gu: "દસ્તાવેજ અપલોડ કરો" },
  "Choose a PNG, JPEG or WebP image up to 1 MB.": {
    hi: "अधिकतम 1 MB की PNG, JPEG या WebP छवि चुनें।",
    gu: "વધુમાં વધુ 1 MB ની PNG, JPEG કે WebP છબી પસંદ કરો.",
  },
  "Preview image": { hi: "छवि देखें", gu: "છબી જુઓ" },
  "Document preview": {
    hi: "दस्तावेज़ का पूर्वावलोकन",
    gu: "દસ્તાવેજનું પૂર્વદર્શન",
  },
  "Close preview": { hi: "पूर्वावलोकन बंद करें", gu: "પૂર્વદર્શન બંધ કરો" },
  "Download image": { hi: "छवि डाउनलोड करें", gu: "છબી ડાઉનલોડ કરો" },
  "Delete document": { hi: "दस्तावेज़ हटाएँ", gu: "દસ્તાવેજ દૂર કરો" },
  "Delete document?": { hi: "दस्तावेज़ हटाएँ?", gu: "દસ્તાવેજ દૂર કરવો?" },
  "This removes the uploaded image from this user profile.": {
    hi: "यह इस प्रोफ़ाइल से अपलोड की गई छवि हटा देगा।",
    gu: "આ પ્રોફાઇલમાંથી અપલોડ કરેલી છબી દૂર થશે.",
  },
  "Document uploaded.": {
    hi: "दस्तावेज़ अपलोड हुआ।",
    gu: "દસ્તાવેજ અપલોડ થયો.",
  },
  "Document deleted.": {
    hi: "दस्तावेज़ हटाया गया।",
    gu: "દસ્તાવેજ દૂર કર્યો.",
  },
  IDENTITY: { hi: "पहचान", gu: "ઓળખ" },
  EMPLOYMENT: { hi: "रोजगार", gu: "રોજગાર" },
  "Identity document": { hi: "पहचान दस्तावेज़", gu: "ઓળખ દસ્તાવેજ" },
  "Address proof": { hi: "पते का प्रमाण", gu: "સરનામાનો પુરાવો" },
  "Employment document": { hi: "रोजगार दस्तावेज़", gu: "રોજગાર દસ્તાવેજ" },
  "Other document": { hi: "अन्य दस्तावेज़", gu: "અન્ય દસ્તાવેજ" },
  "Branch activity": { hi: "शाखा की गतिविधि", gu: "શાખાની પ્રવૃત્તિ" },
  "Review changes made in your assigned branch.": {
    hi: "अपनी निर्धारित शाखा में हुए बदलाव देखें।",
    gu: "તમારી સોંપાયેલ શાખામાં થયેલા ફેરફારો જુઓ.",
  },
  "Review agency activity and filter changes by branch.": {
    hi: "एजेंसी की गतिविधि देखें और शाखा के अनुसार बदलाव फ़िल्टर करें।",
    gu: "એજન્સીની પ્રવૃત્તિ જુઓ અને શાખા અનુસાર ફેરફારો ફિલ્ટર કરો.",
  },
  "Agency and all branches": {
    hi: "एजेंसी और सभी शाखाएँ",
    gu: "એજન્સી અને બધી શાખાઓ",
  },
  "Reports & bookings": { hi: "रिपोर्ट और बुकिंग", gu: "અહેવાલો અને બુકિંગ" },
  "Payments & settlements": { hi: "भुगतान और निपटान", gu: "ચુકવણી અને પતાવટ" },
  "Agency policy": { hi: "एजेंसी की नीति", gu: "એજન્સીની નીતિ" },
  "Branch performance": { hi: "शाखा का प्रदर्शन", gu: "શાખાનું પ્રદર્શન" },
  "Booking value and refunds for the selected period.": {
    hi: "चयनित अवधि में बुकिंग का मूल्य और रिफंड।",
    gu: "પસંદ કરેલા સમયગાળામાં બુકિંગનું મૂલ્ય અને રિફંડ.",
  },
  "All team members": { hi: "टीम के सभी सदस्य", gu: "ટીમના બધા સભ્યો" },
  "Monitor collections, bookings and finance within your assigned branch.": {
    hi: "अपनी निर्धारित शाखा के संग्रह, बुकिंग और वित्त की निगरानी करें।",
    gu: "તમારી સોંપાયેલ શાખાની વસૂલાત, બુકિંગ અને નાણાં જુઓ.",
  },
  "Monitor agency finances and compare performance across branches.": {
    hi: "एजेंसी के वित्त की निगरानी करें और शाखाओं के प्रदर्शन की तुलना करें।",
    gu: "એજન્સીના નાણાં જુઓ અને શાખાઓના પ્રદર્શનની સરખામણી કરો.",
  },
  Features: { hi: "सुविधाएँ", gu: "સુવિધાઓ" },
  Guides: { hi: "मार्गदर्शिकाएँ", gu: "માર્ગદર્શિકાઓ" },
  "Bus booking": { hi: "बस बुकिंग", gu: "બસ બુકિંગ" },
  "software.": { hi: "सॉफ़्टवेयर।", gu: "સોફ્ટવેર." },
  "Traos by DigolTech is bus booking and travel agency management software for trip schedules, seat reservations, fleet, branch teams and financial records.":
    {
      hi: "Traos by DigolTech बस बुकिंग और यात्रा एजेंसी प्रबंधन का सॉफ़्टवेयर है, जिसमें यात्रा समय-सारणी, सीट आरक्षण, वाहन, शाखा की टीम और वित्तीय रिकॉर्ड शामिल हैं।",
      gu: "Traos by DigolTech બસ બુકિંગ અને ટ્રાવેલ એજન્સી સંચાલનનું સોફ્ટવેર છે, જેમાં ટ્રિપ સમયપત્રક, સીટ આરક્ષણ, વાહનો, શાખાની ટીમ અને નાણાકીય રેકોર્ડ સામેલ છે.",
    },
  "Give agency owners, branch admins and employees their own operational view, with data scoped to their work.":
    {
      hi: "एजेंसी मालिकों, शाखा एडमिन और कर्मचारियों को उनके काम के अनुसार डेटा और संचालन का दृश्य दें।",
      gu: "એજન્સી માલિકો, શાખા એડમિન અને કર્મચારીઓને તેમના કામ અનુસાર ડેટા અને કામગીરીનું દૃશ્ય આપો.",
    },
} as const satisfies Record<string, { hi: string; gu: string }>;

export type TranslationKey = keyof typeof translations;

export function translate(locale: Locale, key: string): string {
  if (locale === "en") return key;
  const curated = translations[key as TranslationKey]?.[locale];
  const normalizedEnum =
    translations[key.toUpperCase().replaceAll(" ", "_") as TranslationKey]?.[
      locale
    ];
  const generated = generatedTranslations?.[key]?.[locale];
  return curated ?? normalizedEnum ?? generated ?? key;
}

export function formatLocalizedDate(
  locale: Locale,
  value: Date | string | number,
  options?: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(`${locale}-IN`, options).format(
    new Date(value),
  );
}

export function formatLocalizedNumber(
  locale: Locale,
  value: number,
  options?: Intl.NumberFormatOptions,
) {
  return new Intl.NumberFormat(`${locale}-IN`, options).format(value);
}
