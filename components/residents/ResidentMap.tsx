"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, LocateFixed } from "lucide-react";
import type { Map as LeafletMap, LayerGroup } from "leaflet";
import { showToast } from "@/lib/notReady";
import { residentSupportColors, residentSupportLabels, type ResidentModel } from "@/types/models";

/**
 * 町民の訪問先を地図に出す。
 *
 * Leaflet + OpenStreetMap を使う。Google Maps ではないのは、このアプリが
 * output:'export' の静的サイトで、APIキーを埋め込むとブラウザに露出するため
 * （リファラ制限で守る運用と、キーの発行・請求先の管理が要る）。Leaflet なら
 * キーも課金も無しで、ピンの色分けとクラスタ表示までは同じことができる。
 *
 * Leaflet は import された時点で window を触るので、SSR（next build 時の
 * プリレンダー）で落ちる。動的 import で、ブラウザに乗ってから読み込む。
 */

interface Props {
  residents: ResidentModel[];
  /** ピンを選んだとき。詳細シートを開く。 */
  onSelect?: (resident: ResidentModel) => void;
  /**
   * 地図をタップしたとき。座標の置き直しと、その場所での町民の追加に使う。
   * 渡さなければタップは無反応（一覧からの閲覧用）。
   */
  onPickLocation?: (latlng: { latitude: number; longitude: number }) => void;
  /**
   * これから追加しようとしている場所の仮ピン。null なら出さない。
   * 登録済みのピンとは別の見た目にして「まだ登録されていない点」だと分かるようにする。
   */
  draftLocation?: { latitude: number; longitude: number } | null;
  /**
   * この座標へ地図を寄せる（検索結果を選んだとき・町民詳細の住所をタップしたとき）。
   * 同じ町民を続けて選んでも寄せ直せるよう、呼び出しごとに変わる nonce を持たせる
   * （座標だけを依存にすると、同じ場所への2回目の要求が「変化なし」とみなされ無視される）。
   */
  focusRequest?: { latitude: number; longitude: number; nonce: number } | null;
  className?: string;
}

/** 初期表示の中心。大牟田市役所付近。 */
const DEFAULT_CENTER: [number, number] = [33.0301, 130.4453];
const DEFAULT_ZOOM = 14;
/** 現在地へ寄せたときのズーム。DEFAULT_ZOOM より寄せて、隣近所の家並みが見える程度。 */
const LOCATE_ZOOM = 16;
/**
 * 精度の円を描く上限（メートル）。
 *
 * PCのブラウザはIPから測るので誤差が数kmになることがあり、そのまま円にすると
 * 画面が丸ごと青くなって地図が読めない。大きすぎる精度のときは点だけ出す。
 */
const ACCURACY_CIRCLE_MAX_M = 500;
/**
 * 現在地の色。支持見込み「有望」のピン（#1565c0）と見分けがつくよう、
 * それより明るい青にする。精度の円と合わせて、町民のピンとは別物だと分かる。
 */
const CURRENT_COLOR = "#0aa5ff";

function geoErrorMessage(error: GeolocationPositionError): string {
  /*
   * 位置情報は http では使えない（ブラウザが secure context を要求する）。
   * その場合も PERMISSION_DENIED で返るため、案内は許可の話にまとめる。
   */
  if (error.code === error.PERMISSION_DENIED) {
    return "位置情報の利用が許可されていません。ブラウザや端末の設定をご確認ください";
  }
  return "現在地を取得できませんでした。しばらくしてからもう一度お試しください";
}

export function ResidentMap({
  residents,
  onSelect,
  onPickLocation,
  draftLocation,
  focusRequest,
  className,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerLayerRef = useRef<LayerGroup | null>(null);
  const draftLayerRef = useRef<LayerGroup | null>(null);
  const currentLayerRef = useRef<LayerGroup | null>(null);
  /** ピンが入る範囲へ一度でも寄せたか。2回目以降は議員の表示位置を触らない。 */
  const fittedRef = useRef(false);
  /**
   * 現在地。watchPosition で更新するので、歩いて回る間も点が付いてくる。
   * 取れていなければ null（未取得・拒否・失敗のいずれも）。
   */
  const [current, setCurrent] = useState<{
    latitude: number;
    longitude: number;
    /** 誤差半径（メートル）。 */
    accuracy: number;
  } | null>(null);
  /** 位置情報を問い合わせ中。ボタンをスピナーに変えて「押しても無反応」を防ぐ。 */
  const [locating, setLocating] = useState(false);
  /** 直近の失敗理由。ボタンを押されたときだけ出す（自動取得の失敗では黙る）。 */
  const geoErrorRef = useRef<string | null>(null);
  /** 現在地へ一度でも寄せたか。移動のたびに寄せ直すと地図が操作できない。 */
  const centeredRef = useRef(false);
  /** 議員が地図をドラッグしたか。動かした後で現在地が返っても、勝手に引き戻さない。 */
  const draggedRef = useRef(false);
  /*
   * 地図ができたか。現在地の描画 effect を、地図の生成（非同期）の後に
   * もう一度走らせるために state で持つ。位置がキャッシュから即返ると
   * 地図より先に現在地が揃うことがあり、ref だけでは描き逃す。
   */
  const [mapReady, setMapReady] = useState(false);
  /*
   * コールバックは毎レンダーで新しい関数になる。これを effect の依存に入れると
   * 地図を作り直してしまい、操作中に表示位置が戻る。ref 経由で最新版を読む。
   */
  const onSelectRef = useRef(onSelect);
  const onPickRef = useRef(onPickLocation);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onPickRef.current = onPickLocation;
  });

  // 地図の生成は一度だけ
  useEffect(() => {
    let disposed = false;

    (async () => {
      const L = await import("leaflet");
      if (disposed || !containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        center: DEFAULT_CENTER,
        zoom: DEFAULT_ZOOM,
        // 印刷・スクショ抑止の観点とは別に、単純に画面が狭いので余計な操作系は減らす
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);

      map.on("click", (e) => {
        onPickRef.current?.({ latitude: e.latlng.lat, longitude: e.latlng.lng });
      });
      // ドラッグは議員の操作でしか起きない（setView では発火しない）ので、
      // 「自分で見たい場所へ動かした」の判定に使える
      map.on("dragstart", () => {
        draggedRef.current = true;
      });

      // 現在地は町民のピンより下。訪問先が現在地の丸に隠れないようにする
      currentLayerRef.current = L.layerGroup().addTo(map);
      markerLayerRef.current = L.layerGroup().addTo(map);
      // 仮ピンは登録済みのピンより後に足して、重なったとき上に出るようにする
      draftLayerRef.current = L.layerGroup().addTo(map);
      mapRef.current = map;
      setMapReady(true);
    })();

    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerLayerRef.current = null;
      draftLayerRef.current = null;
      currentLayerRef.current = null;
      setMapReady(false);
    };
  }, []);

  /*
   * 現在地の追跡。
   *
   * getCurrentPosition の1発ではなく watchPosition にしているのは、戸別訪問が
   * 「歩きながら次の家へ」という使い方だから。地図を開いている間だけ動かし、
   * 一覧に戻れば（この地図がアンマウントされて）止まる。
   */
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    /*
     * ここでは locating を立てない。開いた直後の自動取得は議員が起こした操作では
     * ないので、勝手にボタンが回り出すと「何かを待たされている」ように見える。
     * スピナーはボタンを押したときだけ。
     */
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setLocating(false);
        geoErrorRef.current = null;
        setCurrent({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      (error) => {
        // 開いた直後の自動取得なので、断られてもここでは黙る。
        // 議員が現在地ボタンを押して初めて、この理由を出す。
        setLocating(false);
        geoErrorRef.current = geoErrorMessage(error);
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 15_000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // ピンの描き直し
  useEffect(() => {
    let disposed = false;

    (async () => {
      const L = await import("leaflet");
      if (disposed) return;
      const layer = markerLayerRef.current;
      const map = mapRef.current;
      if (!layer || !map) return;

      layer.clearLayers();

      const located = residents.filter(
        (r) => typeof r.latitude === "number" && typeof r.longitude === "number"
      );

      for (const r of located) {
        const color = residentSupportColors[r.supportLevel];
        /*
         * 既定のピン画像はPNGを別ファイルで読むうえ、Next.jsのバンドルだと
         * パスがずれて出ないことがある。支持見込みで色を変えたいので、
         * どのみち自前で描く必要がある。
         */
        const marker = L.circleMarker([r.latitude!, r.longitude!], {
          radius: 9,
          color: "#ffffff",
          weight: 2,
          fillColor: color,
          fillOpacity: 1,
        });

        marker.bindTooltip(`${r.name}（${residentSupportLabels[r.supportLevel]}）`, {
          direction: "top",
          offset: [0, -8],
        });
        marker.on("click", (e) => {
          /*
           * ピンを押したときに、地図の click（座標の置き直し）まで走らせない。
           *
           * DOM の stopPropagation() では止まらない。Leaflet はマーカーから
           * 地図への伝播を自前で行っており、L.DomEvent.stopPropagation() が
           * 立てる _stopped の印しか見ないため。素の DOM API で止めたつもりに
           * なると、位置指定モードで既存のピンを押したときに「別の町民の座標が
           * そのピンの位置に書き換わる」という事故になる。
           */
          L.DomEvent.stopPropagation(e);
          onSelectRef.current?.(r);
        });
        marker.addTo(layer);
      }

      /*
       * 全部のピンが入る範囲へ寄せるのは最初の1回だけ。
       *
       * ピンの描き直しは訪問を記録するたび・検索文字を打つたびにも走るため、
       * 毎回寄せ直すと議員が拡げて見ていた場所が勝手に戻ってしまう。
       * 戸別訪問は「今いる区画を拡大したまま次の家へ」という使い方をするので、
       * 表示位置は触られたくない。
       */
      /*
       * animate:false は必須。ここが動く先の演出をしている最中に現在地が返ると、
       * 現在地への setView が Leaflet 内部の「ズーム中は何もしない」判定
       * （_animatingZoom）に当たって黙って捨てられる。初回の位置合わせに
       * 動く演出は要らないので、初めからその位置で描く。
       */
      if (fittedRef.current) return;
      if (located.length === 1) {
        map.setView([located[0].latitude!, located[0].longitude!], DEFAULT_ZOOM, { animate: false });
        fittedRef.current = true;
      } else if (located.length > 1) {
        map.fitBounds(
          L.latLngBounds(located.map((r) => [r.latitude!, r.longitude!] as [number, number])),
          { padding: [40, 40], maxZoom: 16, animate: false }
        );
        fittedRef.current = true;
      }
    })();

    return () => {
      disposed = true;
    };
  }, [residents]);

  /*
   * 仮ピンの描き直し。
   *
   * 依存はオブジェクトではなく座標そのものにする。親が住所の逆引き結果を
   * 同じ state に持っているため、オブジェクトを依存にすると住所が入った瞬間にも
   * 描き直しが走り、仮ピンが一度消えてから出る（点滅して見える）。
   */
  const draftLat = draftLocation?.latitude ?? null;
  const draftLng = draftLocation?.longitude ?? null;
  useEffect(() => {
    let disposed = false;

    (async () => {
      const L = await import("leaflet");
      if (disposed) return;
      const layer = draftLayerRef.current;
      if (!layer) return;

      layer.clearLayers();
      if (draftLat === null || draftLng === null) return;

      /*
       * 登録済みのピン（塗りつぶしの丸）と見分けがつく形にする。白抜き＋破線で
       * 「まだ台帳に無い、いま指している点」を表す。
       *
       * interactive:false は必須。押せる図形にすると、仮ピンの上をタップしたときに
       * 地図の click が発火せず、場所を選び直せなくなる。
       */
      L.circleMarker([draftLat, draftLng], {
        radius: 11,
        color: "#1565c0",
        weight: 3,
        dashArray: "4 3",
        fillColor: "#ffffff",
        fillOpacity: 0.9,
        interactive: false,
      }).addTo(layer);
    })();

    return () => {
      disposed = true;
    };
  }, [draftLat, draftLng]);

  /*
   * 現在地の描き直しと、初回だけの寄せ。
   *
   * 仮ピンと同じ理由で、依存はオブジェクトではなく数値そのものにする。
   */
  const currentLat = current?.latitude ?? null;
  const currentLng = current?.longitude ?? null;
  const currentAccuracy = current?.accuracy ?? 0;
  useEffect(() => {
    let disposed = false;

    (async () => {
      const L = await import("leaflet");
      if (disposed) return;
      const layer = currentLayerRef.current;
      const map = mapRef.current;
      if (!layer || !map) return;

      layer.clearLayers();
      if (currentLat === null || currentLng === null) return;

      /*
       * interactive:false は必須。押せる図形にすると、現在地の丸の上をタップした
       * ときに地図の click が発火せず、その場所に町民を追加できなくなる。
       * 誤差の円は半径が数十mあるので、これを塞ぐと影響が広い。
       */
      if (currentAccuracy > 0 && currentAccuracy <= ACCURACY_CIRCLE_MAX_M) {
        L.circle([currentLat, currentLng], {
          radius: currentAccuracy,
          color: CURRENT_COLOR,
          weight: 1,
          fillColor: CURRENT_COLOR,
          fillOpacity: 0.12,
          interactive: false,
        }).addTo(layer);
      }
      L.circleMarker([currentLat, currentLng], {
        radius: 7,
        color: "#ffffff",
        weight: 3,
        fillColor: CURRENT_COLOR,
        fillOpacity: 1,
        interactive: false,
      }).addTo(layer);

      /*
       * 寄せるのは最初の1回だけ。歩くたびに寄せ直すと、地図を拡げて確かめている
       * 最中に表示が飛ぶ。議員が自分でドラッグした後も寄せない。
       * fittedRef も立てて、後から走るピンの範囲合わせに上書きされないようにする。
       */
      if (centeredRef.current || draggedRef.current) return;
      centeredRef.current = true;
      fittedRef.current = true;
      // ピンの範囲合わせと同じ理由でアニメーション無し（開いた直後の話なので演出は要らない）
      map.setView([currentLat, currentLng], LOCATE_ZOOM, { animate: false });
    })();

    return () => {
      disposed = true;
    };
  }, [currentLat, currentLng, currentAccuracy, mapReady]);

  /** 現在地ボタン。取れていればそこへ寄せ、まだなら取り直す。 */
  function goToCurrentLocation() {
    const map = mapRef.current;
    if (!map) return;

    if (current) {
      // すでに寄って見ている場合にわざわざ引くことはない
      map.setView([current.latitude, current.longitude], Math.max(map.getZoom(), LOCATE_ZOOM));
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      showToast("この端末では現在地を取得できません");
      return;
    }
    if (geoErrorRef.current) {
      showToast(geoErrorRef.current);
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false);
        // 押した以上は寄せる。ドラッグ済みでも今回は寄せてよい
        centeredRef.current = false;
        draggedRef.current = false;
        setCurrent({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      (error) => {
        setLocating(false);
        geoErrorRef.current = geoErrorMessage(error);
        showToast(geoErrorRef.current);
      },
      { enableHighAccuracy: true, timeout: 15_000 }
    );
  }

  /*
   * 検索結果を選んだとき・町民詳細の住所をタップしたときに、その座標へ寄せる。
   * 現在地ボタンと同じく、議員が押した操作なのでアニメーションはそのまま出す
   * （初回の自動位置合わせだけがLeafletのズーム中判定を避けるため animate:false）。
   */
  const focusNonce = focusRequest?.nonce;
  useEffect(() => {
    if (!focusRequest) return;
    const map = mapRef.current;
    // mapReadyより前にfocusRequestが来ることがある（詳細ダイアログから地図表示へ
    // 切り替えた直後は、地図生成の非同期importがまだ終わっていないため）。
    // そのときはmapReadyがtrueになったタイミングでこのeffectがもう一度走る。
    if (!map) return;
    /*
     * ピンの範囲合わせeffect（下記）は import 待ちの非同期処理なので、初回マウントが
     * これと重なると、あちらの「全ピンが入る範囲へ寄せる」が後から効いてこちらの
     * 位置を上書きしかねない。refは参照するたびに最新値を読むので、ここで先に
     * fittedRef を立てておけば、後から解決するあちらの処理は自分で引っ込む。
     */
    fittedRef.current = true;
    map.setView(
      [focusRequest.latitude, focusRequest.longitude],
      Math.max(map.getZoom(), LOCATE_ZOOM)
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce, mapReady]);

  /*
   * isolate（isolation:isolate）で地図を独立した重なり順の中に閉じ込める。
   *
   * Leaflet は自前のCSSでパネルに z-index 400〜700、操作系に 800〜1000 を振る。
   * これらは何もしないとページ全体（body直下のポータル）と同じ土俵で比べられるため、
   * ダイアログ（z-50）やトーストより地図が前に出てしまい、町民の追加フォームが
   * 地図の裏に隠れて入力できなくなる。ここで stacking context を1つ作れば、
   * Leaflet の 1000 は「地図の中での1000」に閉じ、外からは地図全体が
   * 1つの塊として扱われる。
   */
  return (
    <div className={`relative isolate ${className ?? ""}`}>
      <div ref={containerRef} className="h-full w-full" data-testid="resident-map" />
      {/*
       * 現在地ボタンは左下。右下は「町民を追加」、その上（bottom-[84px]）は
       * 「場所を特定できていない方がいます」の案内が使っているので、空いているのは左下だけ。
       *
       * z-[1100] は Leaflet の操作系（自前のCSSで最大1000）より前に出すため。
       * この値が外の重なり順に影響しないのは、親を isolate にしてあるから。
       */}
      <button
        type="button"
        onClick={goToCurrentLocation}
        aria-label="現在地へ移動"
        className="absolute bottom-4 left-4 z-[1100] flex h-12 w-12 items-center justify-center rounded-full border border-line-strong bg-white shadow-raised"
      >
        {locating ? (
          <Loader2 size={22} className="animate-spin text-text-secondary" />
        ) : (
          <LocateFixed size={22} style={{ color: current ? CURRENT_COLOR : undefined }} />
        )}
      </button>
    </div>
  );
}
