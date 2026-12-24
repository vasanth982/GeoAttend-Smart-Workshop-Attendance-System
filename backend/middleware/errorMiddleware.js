module.exports=(err,req,res,next)=>{
 console.error(`[${req.method} ${req.originalUrl}]`,err);
 const status=err.status||500;
 const message=status>=500?'Server error':(err.message||'Request failed');
 res.status(status).json({message});
};
