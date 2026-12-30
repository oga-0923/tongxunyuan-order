"use client";
import { useEffect } from "react";
/** 表示した直後に1回だけ読み込む */
export function useLoad(refresh: () => Promise<void>) { useEffect(() => { void refresh(); }, [refresh]); }
