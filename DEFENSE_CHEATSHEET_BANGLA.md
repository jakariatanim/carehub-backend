# Presentation Defense (নিজের কথায় বলার অভ্যাস করো)
- **২টা repo কেন?** Frontend ও Backend সম্পূর্ণ আলাদা; browser সরাসরি Backend API-তে কল করে।
- **Worker আলাদা কোথায়?** Local-এ আলাদা container; Render Free-তে এক container-এ দুটি আলাদা process। একটা বন্ধ হলে container restart হয়।
- **`5432` কেন?** `LISTEN/NOTIFY` দরকার, যা Session pooler দেয়; `6543` দেয় না।
- **SSE কী?** Server থেকে browser-এ লাইভ খবর পাঠানো। লাইন কাটলে ৩০ সেকেন্ড পরপর Polling।
- **`token_version` কী?** Logout বা reset করলে সংখ্যা বাড়ে, পুরনো সব token বাতিল।
- **Admin রোগীর তথ্য দেখে?** স্বাস্থ্যতথ্যের API-তে `403`। **সৎ সীমা:** password reset করার ক্ষমতা আছে, তাই log ও notice রাখা হয়; SMS যাচাই ভবিষ্যতে।
- **দাম ও ওষুধের rule কতটা সঠিক?** ডেমো তথ্য, rule গুলো `draft`; ফার্মাসিস্টের যাচাই বাকি।
- **Alarm সবসময় বাজবে?** না; tab খোলা থাকতে হবে।
- **AI ব্যবহার করেছ?** হ্যাঁ, Antigravity দিয়ে; আমরা যাচাই করেছি test ও ডেমো দিয়ে। (University-র AI নীতি আগে দেখে নাও।)
