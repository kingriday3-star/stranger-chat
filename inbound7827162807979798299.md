# Stranger Chat — তোমার নিজের অপরিচিত chat website

দুজন অপরিচিত মানুষকে randomly জুড়ে দিয়ে text chat করায়। কোনো account লাগে না, message কোথাও save হয় না।

## যা যা আছে
- Start চাপলেই অপরিচিত মানুষের সাথে match
- নিজের দেশ দেখানো বা লুকানো (flag সহ)
- Skip চাপলে নতুন মানুষ
- "লিখছে…" typing indicator
- কতজন online আছে তা দেখায়
- Spam ঠেকাতে message-এর গতি সীমিত করা আছে

## নিজের computer-এ চালানো
```
npm install
npm start
```
তারপর browser-এ খোলো: http://localhost:3000
দুইটা আলাদা browser tab/window খুলে test করো — দুটো নিজে নিজে match হয়ে যাবে।

## সবার জন্য public করা (free hosting)
সবচেয়ে সহজ উপায় Render.com:
1. render.com-এ free account খোলো (GitHub দিয়ে login করা যায়)
2. এই folder-টা GitHub-এ একটা repository হিসেবে upload করো
3. Render-এ **New → Web Service** বেছে repository-টা select করো
4. Build command: `npm install` — Start command: `npm start`
5. Deploy চাপলেই তোমার website-এর public link পেয়ে যাবে

খেয়াল রেখো: free hosting-এ site কিছুক্ষণ ব্যবহার না হলে ঘুমিয়ে যায়, প্রথমবার খুলতে একটু সময় লাগতে পারে।

## নিজের মতো করে বদলানো
- Site-এর নাম আর লেখা: `public/index.html`
- দেশের তালিকা: একই file-এর `<select id="country">` অংশে
- রং: একই file-এর `<style>` অংশে

## সাবধানতা
এটা 18+ site হিসেবে চালাও। অপরিচিত মানুষের chat-এ খারাপ কথা আসতেই পারে — Skip বাটনটাই সুরক্ষা। পরে চাইলে report/block আর খারাপ শব্দের filter যোগ করা যাবে।
