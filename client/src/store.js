import {configureStore,createSlice} from '@reduxjs/toolkit';
const saved=JSON.parse(localStorage.getItem('auth')||'null');const auth=createSlice({name:'auth',initialState:saved, reducers:{setAuth:(_,a)=>a.payload,logout:()=>null}});export const {setAuth,logout}=auth.actions;export const store=configureStore({reducer:{auth:auth.reducer}});
