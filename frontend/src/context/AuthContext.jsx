import {createContext,useContext,useEffect,useState} from 'react';
import api from '../services/api';
import toast from 'react-hot-toast';
const AuthContext=createContext(null);
function storedUser(){
 try{return JSON.parse(localStorage.getItem('geoattend_user')||'null')}catch{return null}
}
export function AuthProvider({children}){
 const[user,setUser]=useState(storedUser);
 const[loading,setLoading]=useState(true);
 useEffect(()=>{
  const token=localStorage.getItem('geoattend_token');
  if(!token){setLoading(false);return}
  api.get('/auth/me')
   .then(response=>{
    setUser(response.data.user);
    localStorage.setItem('geoattend_user',JSON.stringify(response.data.user));
   })
   .catch(error=>{
    if(error.response?.status===401||error.response?.status===404){
     localStorage.removeItem('geoattend_token');
     localStorage.removeItem('geoattend_user');
     setUser(null);
    }else{
     toast.error('Could not verify your saved session. Check the backend connection.');
    }
   })
   .finally(()=>setLoading(false));
 },[]);
 const save=(data)=>{
  localStorage.setItem('geoattend_token',data.token);
  localStorage.setItem('geoattend_user',JSON.stringify(data.user));
  setUser(data.user);
 };
 const logout=()=>{
  localStorage.removeItem('geoattend_token');
  localStorage.removeItem('geoattend_user');
  setUser(null);
 };
 return <AuthContext.Provider value={{user,loading,save,logout,setUser}}>{children}</AuthContext.Provider>;
}
export const useAuth=()=>useContext(AuthContext);
