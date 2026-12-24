require('dotenv').config();
const express=require('express'),cors=require('cors');
const {validateJwtSecret}=require('./config/authConfig');
const {validateRuntimeConfig}=require('./config/runtimeConfig');

let runtimeConfig;
try {
 validateJwtSecret();
 runtimeConfig=validateRuntimeConfig();
} catch (error) {
 console.error(`Server configuration error: ${error.message}`);
 process.exit(1);
}

const app=express();
const allowedOrigins=(process.env.CORS_ORIGIN||'http://localhost:5173,http://127.0.0.1:5173')
 .split(',')
 .map(origin=>origin.trim())
 .filter(Boolean);
app.use(cors({
 origin(origin,callback){
  if(!origin||allowedOrigins.includes(origin))return callback(null,true);
  callback(new Error(`CORS origin denied: ${origin}`));
 },
 credentials:true,
 methods:['GET','POST','PUT','DELETE','OPTIONS','PATCH'],
 allowedHeaders:['Content-Type','Authorization'],
 optionsSuccessStatus:204
}));
app.use(express.json({limit:'1mb'}));
app.use('/api/auth',require('./routes/authRoutes'));
app.use('/api/students',require('./routes/studentRoutes'));
app.use('/api/workshops',require('./routes/workshopRoutes'));
app.use('/api/attendance',require('./routes/attendanceRoutes'));
app.use('/api/admin',require('./routes/adminRoutes'));
app.use('/api/admin/emails',require('./routes/emailRoutes'));
app.get('/api/health',(req,res)=>res.json({status:'ok',app:'GeoAttend'}));
app.use(require('./middleware/errorMiddleware'));
require('./jobs/attendanceReminderJob')(runtimeConfig);
const port=process.env.PORT||5000;
app.listen(port,'127.0.0.1',()=>console.log(`GeoAttend backend running on http://127.0.0.1:${port}`));
