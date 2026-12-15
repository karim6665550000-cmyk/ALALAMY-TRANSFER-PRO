package com.alalamy.transfer

import android.content.ContentResolver

object AppContextHolder {
    @Volatile var resolver: ContentResolver? = null
}
