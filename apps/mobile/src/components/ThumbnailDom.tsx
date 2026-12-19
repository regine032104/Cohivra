'use dom';

import type { DOMProps } from 'expo/dom';
import { useEffect } from 'react';

// Run only while preparing a newly selected image. Never upload the original.
export default function ThumbnailDom({ source, done }: {source:string;done:(url:string)=>Promise<void>;dom?:DOMProps}) {
  useEffect(()=>{
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const side = Math.min(image.naturalWidth,image.naturalHeight);
      if (ctx && side) {
        for (const size of [192,144,96]) {
          canvas.width = canvas.height = size;
          ctx.fillStyle = '#fff';
          ctx.fillRect(0,0,size,size);
          ctx.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,size,size);
          const jpeg = canvas.toDataURL('image/jpeg',0.84);
          if (jpeg.length<=24576 && jpeg.startsWith('data:image/jpeg;base64,/9j/')) return void done(jpeg);
        }
      }
      void done('');
    };
    image.onerror = () => void done('');
    image.src = source;
    return ()=>{ image.onload = image.onerror = null; };
  },[source,done]);
  return null;
}
