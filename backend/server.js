require('dotenv').config();
const app = require("./src/app.js");
const connectDB = require("./src/config/db.js");

const PORT = process.env.PORT || 5001;

connectDB();

app.listen(PORT, () => {
   console.log("server is running on PORT: http://localhost:" + PORT);     
})