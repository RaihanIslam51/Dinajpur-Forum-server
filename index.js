// server.js

require('dotenv').config(); // Load environment variables

const express = require('express');
const cors = require('cors');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');

const app = express();
const port = process.env.PORT || 5000;
const uri = process.env.DATABASE_URL;
const Stripe = require('stripe');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

// ===== Middleware =====
app.use(cors({
  origin: [
    "https://dinajpur-forum.web.app",
    "http://localhost:5173"
  ],
  credentials: true, // Allow cookies / auth headers
}));
app.use(express.json());

const admin = require("firebase-admin");

const serviceAccount = require("./firebase-admin-key.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});



// ===== Root Route =====
app.get('/', (req, res) => {
  res.send('ForumHub Server is Running!');
});

// ===== MongoDB Setup =====
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

// ===== Start Server & DB Connection =====
async function startServer() {
  try {
    // Connect to MongoDB
    // await client.connect();

    // Select database and collection
    const database = client.db("AIUB-Dinajpur-Forum");
    const postsCollection = database.collection("All-User-Post");
    const paymentsCollection = database.collection("Payment-All")
    const usersCollection = database.collection("Users-info")
    const commentsCollection = database.collection("Comment-collection")
    const announcementsCollection = database.collection("all-Announcement")
    const tagsCollection = database.collection("admin-tag")
    const reportCollection = database.collection("All-report")

    console.log('✅ Connected to MongoDB');






    const verifyFBToken = async (req, res, next) => {
      const authHeader = req.headers.authorization;
      // console.log("authheader tokemmm",authHeader);
      
      if (!authHeader) {
        return res.status(401).send({ message: 'unauthorized access' })
      }
      const token = authHeader.split(' ')[1];
      if (!token) {
        return res.status(401).send({ message: 'unauthorized access' })
      }
        
      // verify the token
      try {
        const decoded = await admin.auth().verifyIdToken(token);
        req.decoded = decoded;
        next();
      }
      catch (error) {
        return res.status(403).send({ message: 'forbidden access' })
      }
    }







    //admin verify
    const verifyAdmin = async (req, res, next) => {
      const email = req.decoded.email;
      const query = { email }
      const user = await usersCollection.findOne(query);
      if (!user || user.role !== 'admin') {
        return res.status(403).send({ message: 'forbidden access' })
      }
      next();
    }



    //admin get
    app.get('/userss/:email/role',verifyFBToken, async (req, res) => {
      try {
        const email = req.params.email;

        if (!email) {
          return res.status(400).send({ message: 'Email is required' });
        }

        const user = await usersCollection.findOne({ email });

        if (!user) {
          return res.status(404).send({ message: 'User not found' });
        }

        res.send({ role: user.role || 'user' });
      } catch (error) {
        console.error('Error getting user role:', error);
        res.status(500).send({ message: 'Failed to get role' });
      }
    });


    //report api
    // Assuming you have already connected MongoDB and defined reportCollection
    app.post("/reported-comments", async (req, res) => {
      const reportData = req.body;
      const { email, comment } = reportData;

      try {
        // Check if this user already reported the same comment
        const existingReport = await reportCollection.findOne({
          email,
          comment,
        });

        if (existingReport) {
          return res.status(400).json({
            success: false,
            message: "You have already reported this comment.",
          });
        }

        // Add timestamp
        reportData.reportedAt = new Date();

        const result = await reportCollection.insertOne(reportData);

        res.status(201).json({
          success: true,
          message: "Reported feedback saved successfully",
          insertedId: result.insertedId,
        });
      } catch (error) {
        console.error("Error saving report:", error);
        res.status(500).json({
          success: false,
          message: "Failed to save report",
        });
      }
    });

    //get all report
    app.get("/allreport",verifyFBToken,verifyAdmin, async (req, res) => {
      const result = await reportCollection.find().toArray()
      res.send(result)
    })
    //deleted report
    app.delete("/report/:id",verifyFBToken,verifyAdmin, async (req, res) => {
      const id = req.params.id;
      const result = await reportCollection.deleteOne({ _id: new ObjectId(id) });
      res.send(result);
    });





    // all comment
    app.post("/post/comment/:postId", async (req, res) => {
      try {
        const { postId } = req.params;
        const { authorName, authorEmail, comment } = req.body;

        if (!authorName || !authorEmail || !comment) {
          return res.status(400).json({ error: "Missing required fields." });
        }

        if (!ObjectId.isValid(postId)) {
          return res.status(400).json({ error: "Invalid post ID." });
        }

        // Check if post exists
        const postExists = await postsCollection.findOne({ _id: new ObjectId(postId) });
        if (!postExists) {
          return res.status(404).json({ error: "Post not found." });
        }

        // Create new comment document with reference to postId
        const newComment = {
          postId: new ObjectId(postId),
          authorName,
          authorEmail,
          comment,
          date: new Date(),
        };

        const insertResult = await commentsCollection.insertOne(newComment);

        res.status(201).json({
          message: "Comment added successfully.",
          commentId: insertResult.insertedId,
          comment: newComment,
        });
      } catch (error) {
        console.error("Error adding comment:", error);
        res.status(500).json({ error: "Internal server error." });
      }
    });

    app.get("/comment",verifyFBToken, async (req, res) => {
      const result = await commentsCollection.find().toArray()
      res.send(result)
    })
    // Count total number of comments
    app.get("/comments/count", async (req, res) => {
      try {
        const count = await commentsCollection.estimatedDocumentCount();
        res.status(200).json({ totalComments: count });
      } catch (error) {
        console.error("Error counting comments:", error);
        res.status(500).json({ message: "Failed to count comments" });
      }
    });
    //number of post
    app.get("/posts/count", async (req, res) => {
      try {
        const count = await postsCollection.estimatedDocumentCount();
        res.status(200).json({ totalPost: count });
      } catch (error) {
        console.error("Error counting comments:", error);
        res.status(500).json({ message: "Failed to count comments" });
      }
    });
    //number of users
    app.get("/users/counts", async (req, res) => {
      try {
        const count = await usersCollection.estimatedDocumentCount();
        res.status(200).json({ totalusers: count });
      } catch (error) {
        console.error("Error counting comments:", error);
        res.status(500).json({ message: "Failed to count comments" });
      }
    });
    //
    // Tag insert API
    app.post("/tags", async (req, res) => {
      try {
        const tagData = req.body;


        // Validate input
        if (!tagData.name || !tagData.value) {
          return res.status(400).json({ message: "Tag name and value are required" });
        }

        // Check if tag already exists (optional)
        const existing = await tagsCollection.findOne({ name: tagData.name });
        if (existing) {
          return res.status(400).json({ message: "Tag already exists" });
        }

        const result = await tagsCollection.insertOne(tagData);
        res.status(201).json({
          message: "Tag created successfully",
          insertedId: result.insertedId,
        });
      } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Internal Server Error" });
      }
    });

    //get tags
    app.get("/tags", async (req, res) => {
      try {
        const tags = await tagsCollection.find().toArray();
        res.json(tags);
      } catch (error) {
        console.error(error);
        res.status(500).json({ message: "Failed to get tags" });
      }
    });




    app.get("/post/comments/:postId", async (req, res) => {
      try {
        const { postId } = req.params;

        if (!ObjectId.isValid(postId)) {
          return res.status(400).json({ error: "Invalid post ID." });
        }

        // Fetch all comments linked to this postId, sorted by date ascending
        const comments = await commentsCollection
          .find({ postId: new ObjectId(postId) })
          .sort({ date: 1 })
          .toArray();

        res.json(comments);
      } catch (error) {
        console.error("Error fetching comments:", error);
        res.status(500).json({ error: "Internal server error." });
      }
    });


    //admin profile api
    app.get("/users",verifyFBToken,async (req, res) => {
      try {
        const { email } = req.query;
        let query = {};

        if (email) {
          query.email = { $regex: email, $options: "i" };
        }

        const users = await usersCollection.find(query).toArray();

        // Add calculated subscription status
        const modified = users.map(user => ({
          ...user,
          membership:
            user.payment_status === "Gold Badge" ? "Paid" : "Unpaid",
        }));

        res.json(modified);
      } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    });

    //admin data get
    app.get("/users/:email/role", async (req, res) => {
      try {
        let email = req.params.email;
        if (!email) {
          return res.status(400).send({ message: "Email is required" });
        }
        email = email.toLowerCase();

        // console.log("Finding admin user with:", { email, role: "admin" });
        const user = await usersCollection.findOne({ email: email, role: "admin" });
        // console.log("Found user:", user);

        if (!user) {
          return res.status(404).send({ message: "Admin user not found" });
        }
        res.status(200).json(user);

      } catch (error) {
        console.error("Error fetching admin user:", error);
        res.status(500).send({ message: "Internal server error" });
      }
    });
    //update user role

    app.put("/users/admin",verifyFBToken,verifyAdmin, async (req, res) => {
      const { email, role } = req.body;

      if (!email || !role) {
        return res.status(400).json({ success: false, message: "Email and role are required" });
      }

      try {
        const result = await usersCollection.updateOne(
          { email },
          { $set: { role } }
        );

        if (result.matchedCount === 0) {
          return res.status(404).json({ success: false, message: "User not found" });
        }

        if (result.modifiedCount === 0) {
          // No update was done because role was already the same
          return res.status(200).json({ success: true, message: "Role unchanged" });
        }

        res.status(200).json({ success: true, message: "Role updated successfully" });
      } catch (error) {
        console.error("Error updating role:", error);
        res.status(500).json({ success: false, message: "Error updating role" });
      }
    });


    //deleted user 
    app.delete("/users/:email",verifyFBToken, async (req, res) => {
      const { email } = req.params;

      try {
        const result = await usersCollection.deleteOne({ email });
        if (result.deletedCount > 0) {
          res.json({ success: true });
        } else {
          res.status(404).json({ message: "User not found" });
        }
      } catch (error) {
        res.status(500).json({ message: "Error deleting user" });
      }
    });

    //Announcement api
    app.post("/announcements",verifyFBToken,verifyAdmin, async (req, res) => {
      const data = req.body
      const result = await announcementsCollection.insertOne(data)
      res.send(result)
    })

    app.get("/announcements", async (req, res) => {
      const result = await announcementsCollection.find().toArray()
      res.send(result)
    })


    //all user info
    app.post("/users", async (req, res) => {
      const email = req.body.email



      const EmailExits = await usersCollection.findOne({ email })
      if (EmailExits) {
        return res.send({ message: "user already exit" })
      }


      const data = req.body;
      const result = await usersCollection.insertOne(data)
      res.send(result)
    })

    //
    app.get("/users", async (req, res) => {
      const { email } = req.query
      const query = { email: email }
      const result = await usersCollection.findOne(query)
      res.send(result)
    })
    //update status
    app.patch('/users/payment-status/:email', async (req, res) => {
      const email = req.params.email;
      const { payment_status } = req.body;
      // console.log( "show email data",email, payment_status);


      const result = await usersCollection.updateOne(
        { email },
        { $set: { payment_status } }
      );

      res.send(result);
    });

    

    app.get('/posts/counts', async (req, res) => {
      try {
        const { email } = req.query;

        // Validate email presence
        if (!email) {
          return res.status(400).json({ error: 'Email is required' });
        }

        // Fetch user by email
        const user = await usersCollection.findOne({ email });

        if (!user) {
          return res.status(404).json({ error: 'User not found' });
        }

        // Count the number of posts by the user
        const postCount = await postsCollection.countDocuments({ authorEmail: email });

        // Respond with post count and badge
        res.json({
          count: postCount,
          badge: user.payment_status || 'Bronze Badge' // Default if no badge
        });

      } catch (error) {
        console.error('Error fetching post count:', error);
        res.status(500).json({
          error: 'Failed to fetch post count',
          message: error.message,
        });
      }
    });














    //Home page details all api






    //all post data get
    app.get("/allpost", async (req, res) => {
      const result = await postsCollection.find().toArray()
      res.send(result)
    })




     app.get("/mypost",verifyFBToken, async (req, res) => {
      const { email }=req.query
      // console.log("individual", email);
      const query = {authorEmail : email}
      const result = await postsCollection.find(query).toArray()
      res.send(result)
     })

    //single data
    app.get("/allpost/:id",verifyFBToken, async (req, res) => {

      const { id } = req.params

      const query = { _id: new ObjectId(id) };

      const result = await postsCollection.find(query).toArray()
      res.send(result)
    })


    // PATCH API to toggle upvote/downvote
    app.patch("/post/vote/:id", async (req, res) => {
      const { id } = req.params;
      const { email, type } = req.body; // type: "up" or "down"

      if (!email || !["up", "down"].includes(type)) {
        return res.status(400).send({ error: "Email and valid vote type required." });
      }

      try {
        const query = { _id: new ObjectId(id) };

        const post = await postsCollection.findOne(query);
        if (!post) return res.status(404).send({ error: "Post not found" });

        const upVotes = post.upVote || [];
        const downVotes = post.downVote || [];

        if (type === "up") {
          if (upVotes.includes(email)) {
            // Remove upvote (toggle off)
            await postsCollection.updateOne(query, { $pull: { upVote: email } });
          } else {
            // Add upvote and remove downvote if exists
            await postsCollection.updateOne(query, {
              $addToSet: { upVote: email },
              $pull: { downVote: email },
            });
          }
        } else if (type === "down") {
          if (downVotes.includes(email)) {
            // Remove downvote (toggle off)
            await postsCollection.updateOne(query, { $pull: { downVote: email } });
          } else {
            // Add downvote and remove upvote if exists
            await postsCollection.updateOne(query, {
              $addToSet: { downVote: email },
              $pull: { upVote: email },
            });
          }
        }

        const updatedPost = await postsCollection.findOne(query);
        res.send(updatedPost);
      } catch (error) {
        console.error("Vote update error:", error);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });


    app.get("/post/upvotecount/:id",verifyFBToken, async (req, res) => {
      try {
        const { id } = req.params;
        const query = { _id: new ObjectId(id) };

        const post = await postsCollection.findOne(query, { projection: { upVote: 1 } });
        if (!post) return res.status(404).send({ error: "Post not found" });

        const count = (post.upVote || []).length;
        res.send({ upVoteCount: count });
      } catch (error) {
        console.error(error);
        res.status(500).send({ error: "Server error" });
      }
    });






    //  user add all POST 
    app.post("/addposts", async (req, res) => {
      const post = req.body;
      const result = await postsCollection.insertOne(post);
      res.send(result);
    });

    // GET /posts/count?email=user@example.com
    app.get('/addposts/count',verifyFBToken, async (req, res) => {
      const email = req.query.email;
      const count = await postsCollection.countDocuments({ authorEmail: email });
      res.send({ count });
    });

    // ✅ Get posts by user email
    app.get('/posts',verifyFBToken, async (req, res) => {
      const email = req.query.email;
      if (!email) return res.status(400).send({ error: 'Email is required' });

      try {
        const posts = await postsCollection.find({ authorEmail: email }).toArray();
        res.send(posts);
      } catch (err) {
        res.status(500).send({ error: 'Failed to fetch posts' });
      }
    });
    //delete api
    app.delete('/posts/:id', async (req, res) => {
      const id = req.params.id;

      
      // console.log("id show", req.headers);
      try {
        const result = await postsCollection.deleteOne({ _id: new ObjectId(id) });
        res.send(result);
      } catch (err) {
        res.status(500).send({ error: 'Failed to delete post' });
      }
    });

    //Banner search
    // GET /posts/search?tag=react
    app.get('/addposts',verifyFBToken, async (req, res) => {
      const tag = req.query.tag;
      console.log("tag name", tag);

      if (!tag) return res.status(400).json({ message: 'Tag is required' });

      try {
        const query = {
          tag: { $regex: tag, $options: 'i' } // case-insensitive partial match
        };

        const posts = await postsCollection.find(query).toArray();
        res.json(posts);
      } catch (error) {
        res.status(500).json({ message: 'Search failed', error });
      }
    });

    //tag show section

    app.get('/tagss',verifyFBToken, async (req, res) => {
      try {
        const tags = await postsCollection.find().toArray(); // assuming tags is an array in each post
        res.json(tags);
      } catch (err) {
        res.status(500).json({ message: 'Failed to fetch tags', error: err });
      }
    });

    //stripe payment method
    app.post('/create-payment-intent', async (req, res) => {
      try {
        // ✅ Fixed amount: 100 BDT = ~1 USD (you can change this)
        const amountInCents = 100 * 100; // 100 Taka in Poisha/Cents

        const paymentIntent = await stripe.paymentIntents.create({
          amount: amountInCents,
          currency: 'usd', // use 'usd' or 'bdt' if supported
          payment_method_types: ['card'],
        });

        res.send({ clientSecret: paymentIntent.client_secret });
      } catch (error) {
        console.error("Stripe Membership Payment Error:", error);
        res.status(500).json({ error: error.message });
      }
    });


    app.post('/membership-payment', async (req, res) => {
      try {
        const { email, amount, paymentMethod, transactionId } = req.body;

        // // Step 2: Record the membership payment
        const membershipPaymentDoc = {
          email,
          amount,
          paymentMethod,
          transactionId,
          paid_at: new Date(),
          paid_at_string: new Date().toISOString(),
          purpose: 'membership',
        };

        const result = await paymentsCollection.insertOne(membershipPaymentDoc);

        res.status(201).send({
          message: 'Membership payment successful and user updated',
          insertedId: result.insertedId,
        });
      } catch (error) {
        console.error('Membership Payment Error:', error);
        res.status(500).send({ message: 'Failed to process membership payment' });
      }
    });







    // Start server
    app.listen(port, () => {
      console.log(`✅ Server is running on http://localhost:${port}`);
    });
  } catch (error) {
    console.error('❌ MongoDB connection failed:', error);
    process.exit(1);
  }
}

startServer();
