import ButtonImage from "../../assets/images/button.png";
import "./Catalog.scss";
import CatalogItem from "./catalogItem/CatalogItem";
import { fetchAllMainCategory } from "../../http/KategoryApi";
import { useState, useEffect } from "react";
import CatalogInfoSlide from "../catalogInfoSlide/CatalogInfoSlide";
import { compareMainCategoriesDefault } from "../../utils/defaultSort";

export default function Catalog() {
    const [allKategory, setAllKategory] = useState([]);
    const [itemsCounter, setItemsCounter] = useState([]);
    const [isCategotyActive, setIsCategoryActive] = useState(false);

    useEffect(() => {
        fetchAllMainCategory().then(data => {
            // Позиция из админки (перетаскивание), при совпадении — по названию
            const sortedCategories = Array.isArray(data) ? [...data].sort(compareMainCategoriesDefault) : [];

            setAllKategory(sortedCategories);

        });
    }, []);

    return (
        <>
            <section className="catalog_section">
                {allKategory.length > 0 && allKategory.map((item, index) => (
                    <CatalogItem
                        key={item.id}
                        counter={"0" + (index + 1)}
                        image={item.image}
                        label={item.name}
                        itemAllias={item.alias || 'main-kategory'}
                        item_counter={item.itemsCount}
                        featured={item.gridSpace}
                    />
                ))}
            </section>
            {isCategotyActive ? <CatalogInfoSlide setIsCategoryActive={setIsCategoryActive} /> : <></>}
        </>
    );
}