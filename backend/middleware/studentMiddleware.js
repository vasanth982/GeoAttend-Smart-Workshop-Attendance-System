module.exports=(req,res,next)=>req.user?.role==='STUDENT'?next():res.status(403).json({message:'Student access required'});
