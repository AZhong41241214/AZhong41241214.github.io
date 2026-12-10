"""
app.py:用 Flask 在自己的電腦(本地端)開啟個人網站,方便邊改邊看。

使用方式:
    1. 安裝套件:  pip install flask
    2. 啟動:      python app.py
    3. 打開瀏覽器:http://127.0.0.1:5000

注意:這只是「本地預覽」用,網站正式上線仍然是 GitHub Pages(只讀 HTML/CSS/JS)。
"""

from flask import Flask, redirect

# ---------- 1. 建立 Flask 應用程式 ----------
# static_folder:把 frontend 資料夾當成靜態檔案資料夾(HTML、CSS、JS、圖片都在裡面)
# static_url_path:網址前面加上 /frontend,和 GitHub Pages 上的網址結構一樣,
#                  所以 HTML 裡的相對路徑(例如 ../css/style.css)本地端也能正常運作
app = Flask(__name__, static_folder="frontend", static_url_path="/frontend")

# 開發時不快取靜態檔案:修改 HTML/CSS/JS 後,重新整理頁面就能看到最新結果
app.config["SEND_FILE_MAX_AGE_DEFAULT"] = 0


# ---------- 2. 路由(網址對應到哪個頁面) ----------

@app.route("/")
def home():
    """打開 http://127.0.0.1:5000/ 時,自動跳到個人網站首頁"""
    return redirect("/frontend/html/index.html")


@app.route("/learn")
def learn():
    """打開 http://127.0.0.1:5000/learn 時,直接進入「程式語言學習小天地」"""
    return redirect("/frontend/html/learn.html")


# ---------- 3. 啟動伺服器 ----------
if __name__ == "__main__":
    # debug=True:程式碼有修改時自動重新啟動,出錯時顯示詳細錯誤訊息
    # port=5000:網址是 http://127.0.0.1:5000
    app.run(debug=True, port=5000)
