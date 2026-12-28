import {test,expect} from '@playwright/test'
test('导入预览、重载和重复迁移',async({page:p})=>{
 await p.clock.setFixedTime('2026-12-28T08:30:00+08:00')
 await p.goto('/');await p.click('#nav-schedule');await p.getByText('学期设置').click()
 await p.locator('input[type=date]').fill('2026-12-28');await p.getByText('确认学期').click()
 for(let n=0;n<2;n++){
 await p.getByText('课表导入').click()
 await p.getByLabel('课表内容').fill('数据结构,一,1,2,1-3,8-16单,楼,师')
 await p.getByText('预览').click()
 if(!n){await p.getByText('确认追加').click();await expect(p.locator('.tt-course')).toHaveCount(1);await p.reload();await expect(p.locator('.class-name')).toHaveText('数据结构');await p.click('#nav-schedule')}
 else await expect(p.getByRole('status')).toContainText('跳过重复 1')
 }
})
