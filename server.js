const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const dotenv = require("dotenv");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

dotenv.config();
const app = express();

app.use(cors());
app.use(express.json({ limit: "10mb" }));

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch((err) => console.log(err));

const userSchema = new mongoose.Schema({
  name: String,
  email: String,
  password: String,
  bio: { type: String, default: "Creative visual explorer" },
  savedPosts: [{ type: mongoose.Schema.Types.ObjectId, ref: "Post" }],
});

const postSchema = new mongoose.Schema(
  {
    title: String,
    description: String,
    image: String,
    category: String,
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    comments: [
      {
        userName: String,
        text: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

const User = mongoose.model("User", userSchema);
const Post = mongoose.model("Post", postSchema);

const auth = (req, res, next) => {
  const token = req.headers.authorization;
  if (!token) return res.status(401).json({ message: "Login required" });

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Invalid token" });
  }
};

app.post("/api/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const oldUser = await User.findOne({ email });

    if (oldUser) return res.json({ message: "Email already exists" });

    const hashed = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email, password: hashed });

    res.json({ message: "Registered successfully", user });
  } catch (err) {
    res.status(500).json(err);
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email });

    if (!user) return res.json({ message: "User not found" });

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.json({ message: "Wrong password" });

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET);
    res.json({ message: "Login success", token, user });
  } catch (err) {
    res.status(500).json(err);
  }
});

app.get("/api/me", auth, async (req, res) => {
  const user = await User.findById(req.user.id).populate("savedPosts");
  const posts = await Post.find({ user: req.user.id });
  res.json({ user, posts });
});

app.post("/api/posts", auth, async (req, res) => {
  const post = await Post.create({ ...req.body, user: req.user.id });
  res.json(post);
});

app.get("/api/posts", async (req, res) => {
  const search = req.query.search || "";
  const category = req.query.category || "";

  const query = {
    $or: [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { category: { $regex: search, $options: "i" } },
    ],
  };

  if (category && category !== "All") query.category = category;

  const posts = await Post.find(query).populate("user", "name email").sort({ createdAt: -1 });
  res.json(posts);
});

app.put("/api/posts/:id/like", auth, async (req, res) => {
  const post = await Post.findById(req.params.id);
  const userId = req.user.id;

  if (post.likes.includes(userId)) {
    post.likes = post.likes.filter((id) => id.toString() !== userId);
  } else {
    post.likes.push(userId);
  }

  await post.save();
  res.json(post);
});

app.put("/api/posts/:id/save", auth, async (req, res) => {
  const user = await User.findById(req.user.id);
  const postId = req.params.id;

  if (user.savedPosts.includes(postId)) {
    user.savedPosts = user.savedPosts.filter((id) => id.toString() !== postId);
  } else {
    user.savedPosts.push(postId);
  }

  await user.save();
  res.json(user);
});

app.post("/api/posts/:id/comment", auth, async (req, res) => {
  const user = await User.findById(req.user.id);
  const post = await Post.findById(req.params.id);

  post.comments.push({
    userName: user.name,
    text: req.body.text,
  });

  await post.save();
  res.json(post);
});

app.get("/", (req, res) => {
  res.send(`
<!DOCTYPE html>
<html>
<head>
<title>Pinspire</title>
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<style>
*{box-sizing:border-box}
body{
  margin:0;
  font-family:Arial, sans-serif;
  background:linear-gradient(135deg,#fff 0%,#ffe6e6 45%,#ff4d4d 100%);
  min-height:100vh;
  color:#222;
}
nav{
  position:sticky;
  top:0;
  z-index:10;
  background:rgba(255,255,255,.9);
  backdrop-filter:blur(14px);
  padding:16px 28px;
  display:flex;
  justify-content:space-between;
  align-items:center;
  box-shadow:0 8px 25px rgba(255,0,0,.12);
}
.logo{
  font-size:30px;
  font-weight:900;
  background:linear-gradient(90deg,#e60023,#ff6b6b);
  -webkit-background-clip:text;
  color:transparent;
}
.nav-actions{
  display:flex;
  gap:12px;
  align-items:center;
}
input,textarea,select{
  width:100%;
  padding:13px;
  border-radius:14px;
  border:1px solid #ffd0d0;
  outline:none;
  margin:7px 0;
  background:white;
}
button{
  border:none;
  border-radius:14px;
  padding:12px 18px;
  cursor:pointer;
  font-weight:bold;
  background:linear-gradient(90deg,#e60023,#ff5c5c);
  color:white;
  box-shadow:0 8px 18px rgba(230,0,35,.25);
}
button.secondary{
  background:white;
  color:#e60023;
  border:1px solid #ffb3b3;
}
.hero{
  padding:45px 25px 20px;
  text-align:center;
}
.hero h1{
  font-size:50px;
  margin:10px 0;
}
.hero p{
  font-size:18px;
  color:#555;
}
.panel{
  width:94%;
  max-width:1050px;
  margin:20px auto;
  background:rgba(255,255,255,.82);
  padding:22px;
  border-radius:28px;
  box-shadow:0 20px 50px rgba(230,0,35,.14);
}
.grid-form{
  display:grid;
  grid-template-columns:repeat(4,1fr);
  gap:12px;
}
.feed{
  column-count:4;
  column-gap:18px;
  padding:25px;
}
.card{
  break-inside:avoid;
  background:white;
  margin-bottom:18px;
  border-radius:24px;
  overflow:hidden;
  box-shadow:0 16px 35px rgba(0,0,0,.12);
  transition:.3s;
}
.card:hover{
  transform:translateY(-6px);
}
.card img{
  width:100%;
  display:block;
}
.content{
  padding:16px;
}
.badge{
  display:inline-block;
  padding:6px 11px;
  border-radius:999px;
  background:#ffe6e6;
  color:#e60023;
  font-size:12px;
  font-weight:bold;
}
.row{
  display:flex;
  gap:8px;
  flex-wrap:wrap;
  margin-top:10px;
}
.comments{
  margin-top:10px;
  padding:10px;
  background:#fff5f5;
  border-radius:14px;
  font-size:13px;
}
.auth-box{
  max-width:430px;
}
.hidden{display:none}
.profile-card{
  display:grid;
  grid-template-columns:1fr 2fr;
  gap:18px;
}
.searchbar{
  max-width:650px;
  margin:0 auto;
  display:flex;
  gap:10px;
}
@media(max-width:1000px){
  .feed{column-count:3}
  .grid-form{grid-template-columns:1fr 1fr}
}
@media(max-width:700px){
  .feed{column-count:1;padding:14px}
  .hero h1{font-size:34px}
  nav{flex-direction:column;gap:12px}
  .grid-form{grid-template-columns:1fr}
  .profile-card{grid-template-columns:1fr}
  .searchbar{flex-direction:column}
}
</style>
</head>
<body>

<nav>
  <div class="logo">Pinspire</div>
  <div class="nav-actions">
    <button class="secondary" onclick="showHome()">Home</button>
    <button class="secondary" onclick="showProfile()">Profile</button>
    <button onclick="logout()">Logout</button>
  </div>
</nav>

<section class="hero">
  <span class="badge">Pinterest Inspired Full Stack App</span>
  <h1>Discover & Save Creative Ideas</h1>
  <p>Upload visuals, explore posts, like, save, comment and manage your profile.</p>
</section>

<div id="authSection" class="panel auth-box">
  <h2 id="authTitle">Login</h2>
  <input id="name" placeholder="Name" class="hidden">
  <input id="email" placeholder="Email">
  <input id="password" placeholder="Password" type="password">
  <button onclick="authAction()">Login</button>
  <button class="secondary" onclick="toggleAuth()">Create Account</button>
</div>

<div id="appSection" class="hidden">
  <div class="panel">
    <h2>Create New Post</h2>
    <div class="grid-form">
      <input id="postTitle" placeholder="Post title">
      <input id="postImage" placeholder="Image URL">
      <input id="postCategory" placeholder="Category">
      <textarea id="postDesc" placeholder="Description"></textarea>
    </div>
    <button onclick="createPost()">Upload Post</button>
  </div>

  <div class="panel">
    <div class="searchbar">
      <input id="search" placeholder="Search posts..." oninput="loadPosts()">
      <select id="category" onchange="loadPosts()">
        <option>All</option>
        <option>Design</option>
        <option>Nature</option>
        <option>Fashion</option>
        <option>Food</option>
        <option>Travel</option>
        <option>Art</option>
      </select>
    </div>
  </div>

  <div id="profileSection" class="panel hidden"></div>
  <div id="feed" class="feed"></div>
</div>

<script>
let isRegister = false;
let token = localStorage.getItem("token");
let currentUser = JSON.parse(localStorage.getItem("user") || "null");

if(token){
  document.getElementById("authSection").classList.add("hidden");
  document.getElementById("appSection").classList.remove("hidden");
  loadPosts();
}

function toggleAuth(){
  isRegister = !isRegister;
  document.getElementById("authTitle").innerText = isRegister ? "Register" : "Login";
  document.getElementById("name").classList.toggle("hidden");
}

async function authAction(){
  const url = isRegister ? "/api/register" : "/api/login";
  const body = {
    name: document.getElementById("name").value,
    email: document.getElementById("email").value,
    password: document.getElementById("password").value
  };

  const res = await fetch(url,{
    method:"POST",
    headers:{ "Content-Type":"application/json" },
    body:JSON.stringify(body)
  });

  const data = await res.json();

  if(isRegister){
    alert(data.message);
    toggleAuth();
    return;
  }

  if(data.token){
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    token = data.token;
    currentUser = data.user;
    location.reload();
  }else{
    alert(data.message);
  }
}

async function createPost(){
  const post = {
    title: document.getElementById("postTitle").value,
    image: document.getElementById("postImage").value,
    category: document.getElementById("postCategory").value,
    description: document.getElementById("postDesc").value
  };

  await fetch("/api/posts",{
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "Authorization":token
    },
    body:JSON.stringify(post)
  });

  document.getElementById("postTitle").value="";
  document.getElementById("postImage").value="";
  document.getElementById("postCategory").value="";
  document.getElementById("postDesc").value="";
  loadPosts();
}

async function loadPosts(){
  document.getElementById("profileSection").classList.add("hidden");

  const search = document.getElementById("search")?.value || "";
  const category = document.getElementById("category")?.value || "All";

  const res = await fetch("/api/posts?search=" + search + "&category=" + category);
  const posts = await res.json();

  document.getElementById("feed").innerHTML = posts.map(post => \`
    <div class="card">
      <img src="\${post.image}" onerror="this.src='https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?w=600'">
      <div class="content">
        <span class="badge">\${post.category || "Creative"}</span>
        <h3>\${post.title}</h3>
        <p>\${post.description || ""}</p>
        <p><b>By:</b> \${post.user?.name || "User"}</p>

        <div class="row">
          <button onclick="likePost('\${post._id}')">❤️ \${post.likes.length}</button>
          <button onclick="savePost('\${post._id}')">🔖 Save</button>
        </div>

        <div class="comments">
          <b>Comments</b>
          \${post.comments.map(c => \`<p><b>\${c.userName}:</b> \${c.text}</p>\`).join("")}
          <input id="comment-\${post._id}" placeholder="Write comment">
          <button onclick="commentPost('\${post._id}')">Comment</button>
        </div>
      </div>
    </div>
  \`).join("");
}

async function likePost(id){
  await fetch("/api/posts/" + id + "/like",{
    method:"PUT",
    headers:{ "Authorization":token }
  });
  loadPosts();
}

async function savePost(id){
  await fetch("/api/posts/" + id + "/save",{
    method:"PUT",
    headers:{ "Authorization":token }
  });
  alert("Saved / Unsaved successfully");
}

async function commentPost(id){
  const text = document.getElementById("comment-" + id).value;

  await fetch("/api/posts/" + id + "/comment",{
    method:"POST",
    headers:{
      "Content-Type":"application/json",
      "Authorization":token
    },
    body:JSON.stringify({ text })
  });

  loadPosts();
}

async function showProfile(){
  const res = await fetch("/api/me",{
    headers:{ "Authorization":token }
  });

  const data = await res.json();

  document.getElementById("feed").innerHTML = "";
  document.getElementById("profileSection").classList.remove("hidden");

  document.getElementById("profileSection").innerHTML = \`
    <div class="profile-card">
      <div>
        <h2>\${data.user.name}</h2>
        <p>\${data.user.email}</p>
        <p>\${data.user.bio}</p>
      </div>
      <div>
        <h3>My Uploaded Posts: \${data.posts.length}</h3>
        <h3>Saved Posts: \${data.user.savedPosts.length}</h3>
      </div>
    </div>
  \`;
}

function showHome(){
  loadPosts();
}

function logout(){
  localStorage.clear();
  location.reload();
}
</script>

</body>
</html>
`);
});

app.listen(process.env.PORT || 5000, () => {
  console.log("Server Running");
}); 